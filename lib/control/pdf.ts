import puppeteer, { type Browser } from "puppeteer";
import { SESSION_COOKIE } from "@/lib/admin-auth";

// สร้างไฟล์ PDF จากหน้าพิมพ์ของระบบควบคุมบริษัท (/control-company/print/...) ด้วย Chrome แบบ headless ฝั่งเซิร์ฟเวอร์
// เปิดหน้าเดียวกับที่ผู้ใช้สั่งพิมพ์ ด้วย session ของผู้ใช้คนนั้น → PDF หน้าตาเหมือนสั่ง "บันทึกเป็น PDF" จากเบราว์เซอร์
//
// ต้องมี Chrome สำหรับ Puppeteer บนเครื่องที่รันเว็บ: `npx puppeteer browsers install chrome`
// (หรือชี้ไปที่ Chrome ที่ติดตั้งไว้แล้วด้วย env PUPPETEER_EXECUTABLE_PATH)
// env PDF_BASE_URL (ไม่บังคับ) = ที่อยู่ที่เซิร์ฟเวอร์เรียกตัวเองได้ ค่าเริ่มต้น http://localhost:$PORT

const g = globalThis as unknown as { __ccPdfBrowser?: Promise<Browser> };

async function getBrowser(): Promise<Browser> {
  const current = g.__ccPdfBrowser && (await g.__ccPdfBrowser.catch(() => null));
  if (current?.connected) return current;
  g.__ccPdfBrowser = puppeteer.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--font-render-hinting=none"],
  });
  try {
    return await g.__ccPdfBrowser;
  } catch (e) {
    g.__ccPdfBrowser = undefined;
    const msg = (e as Error).message;
    throw new Error(
      /Could not find Chrome|Browser was not found/i.test(msg)
        ? "ยังไม่ได้ติดตั้ง Chrome สำหรับสร้าง PDF บนเซิร์ฟเวอร์ — รัน npx puppeteer browsers install chrome"
        : `เปิด Chrome สำหรับสร้าง PDF ไม่ได้: ${msg.split("\n")[0]}`
    );
  }
}

export function internalOrigin() {
  return (process.env.PDF_BASE_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/+$/, "");
}

/** path = หน้าพิมพ์ เช่น /control-company/print/quotations/<id> · sessionToken = cookie admin_session ของผู้ใช้ */
export async function renderPrintPdf(path: string, sessionToken: string): Promise<Uint8Array> {
  if (!path.startsWith("/control-company/print/")) throw new Error("Invalid print path");
  const origin = internalOrigin();
  const page = await (await getBrowser()).newPage();
  try {
    await page.setCookie({ name: SESSION_COOKIE, value: sessionToken, url: origin, httpOnly: true, sameSite: "Lax" });
    // preview=1 → หน้าพิมพ์ไม่สั่ง window.print() และไม่เรียกบันทึกซ้ำ
    const res = await page.goto(`${origin}${path}?preview=1`, { waitUntil: "load", timeout: 30_000 });
    if (!res || res.status() >= 400) throw new Error(`เปิดหน้าพิมพ์ไม่ได้ (HTTP ${res?.status() ?? "-"})`);
    // รอเนื้อหาเอกสารจริง (หัวกระดาษ) แทนข้อความ "กำลังโหลด..." แล้วรอฟอนต์
    await page.waitForSelector(".sheet .lh", { timeout: 20_000 });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.addStyleTag({ content: "nextjs-portal{display:none!important}" }); // ปุ่ม dev tools ตอน next dev
    return await page.pdf({ format: "A4", preferCSSPageSize: true, printBackground: true });
  } finally {
    await page.close().catch(() => {});
  }
}
