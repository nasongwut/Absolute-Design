import puppeteer, { type Browser } from "puppeteer";
import { SESSION_COOKIE } from "@/lib/admin-auth";
import { UserFacingError, logInternal } from "@/lib/control/errors";

// สร้างไฟล์ PDF จากหน้าพิมพ์ของระบบควบคุมบริษัท (/control-company/print/...) ด้วย Chrome แบบ headless ฝั่งเซิร์ฟเวอร์
// เปิดหน้าเดียวกับที่ผู้ใช้สั่งพิมพ์ ด้วย session ของผู้ใช้คนนั้น → PDF หน้าตาเหมือนสั่ง "บันทึกเป็น PDF" จากเบราว์เซอร์
//
// ต้องมี Chrome สำหรับ Puppeteer บนเครื่องที่รันเว็บ: `npx puppeteer browsers install chrome`
// (หรือชี้ไปที่ Chrome ที่ติดตั้งไว้แล้วด้วย env PUPPETEER_EXECUTABLE_PATH)
// env PDF_BASE_URL (ไม่บังคับ) = ที่อยู่ที่เซิร์ฟเวอร์เรียกตัวเองได้ ค่าเริ่มต้น http://127.0.0.1:$PORT (Next ฟังเฉพาะ 127.0.0.1 ตาม ecosystem.config.js)
//
// ความปลอดภัย:
// - ทุกคำขอใช้ browser context แยก (incognito) → cookie session ของผู้ใช้แต่ละคนไม่ปนกัน และถูกทิ้งเมื่อเสร็จ
// - อนุญาตให้หน้าโหลดได้เฉพาะ origin ภายใน (และ data:/blob:) — คำขอออกไปที่อื่นถูก abort
// - จำกัดจำนวนเรนเดอร์พร้อมกัน + คิว และจำกัดจำนวนครั้งต่อผู้ใช้ (กัน CPU/RAM เต็ม)

const MAX_CONCURRENT = 2;
const MAX_QUEUE = 10;
const RATE_LIMIT = 20; // ครั้ง
const RATE_WINDOW_MS = 10 * 60_000; // ต่อ 10 นาที ต่อผู้ใช้

const g = globalThis as unknown as {
  __ccPdfBrowser?: Promise<Browser>;
  __ccPdfSem?: { active: number; queue: (() => void)[] };
  __ccPdfRate?: Map<string, number[]>;
};
const sem = (g.__ccPdfSem ??= { active: 0, queue: [] });
const rate: Map<string, number[]> = (g.__ccPdfRate ??= new Map());

/** จำกัดจำนวนครั้งต่อผู้ใช้ (เก็บในหน่วยความจำของ process) */
function takeRate(userKey: string) {
  const now = Date.now();
  const hits = (rate.get(userKey) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (hits.length >= RATE_LIMIT) {
    rate.set(userKey, hits);
    throw new UserFacingError("สร้าง PDF บ่อยเกินไป — กรุณารอสักครู่แล้วลองใหม่", 429);
  }
  hits.push(now);
  rate.set(userKey, hits);
  // ล้างผู้ใช้ที่ไม่มีการใช้งานแล้ว ไม่ให้ Map โตไม่จำกัด
  if (rate.size > 1000) for (const [k, v] of rate) if (!v.some((t) => now - t < RATE_WINDOW_MS)) rate.delete(k);
}

/** semaphore: ทำพร้อมกันได้ MAX_CONCURRENT งาน คิวได้ MAX_QUEUE งาน เกินนั้นปฏิเสธทันที */
async function acquire() {
  if (sem.active < MAX_CONCURRENT) {
    sem.active++;
    return;
  }
  if (sem.queue.length >= MAX_QUEUE) throw new UserFacingError("ระบบกำลังสร้าง PDF จำนวนมาก — กรุณาลองใหม่ภายหลัง", 503);
  await new Promise<void>((resolve) => sem.queue.push(resolve)); // ได้สิทธิ์ต่อจากงานที่เสร็จ (active ไม่ลด)
}
function release() {
  const next = sem.queue.shift();
  if (next) next();
  else sem.active--;
}

async function getBrowser(): Promise<Browser> {
  const current = g.__ccPdfBrowser && (await g.__ccPdfBrowser.catch(() => null));
  if (current?.connected) return current;
  // --no-sandbox จำเป็นเฉพาะเมื่อ process รันเป็น root (Chrome ไม่ยอมเปิด sandbox ใต้ root)
  // ถ้ารันด้วยผู้ใช้สิทธิ์ต่ำ (แนะนำ) ให้ Chrome ใช้ sandbox ตามปกติ
  const runningAsRoot = process.getuid?.() === 0;
  g.__ccPdfBrowser = puppeteer.launch({
    headless: true,
    args: [...(runningAsRoot ? ["--no-sandbox"] : []), "--disable-dev-shm-usage", "--font-render-hinting=none"],
  });
  try {
    return await g.__ccPdfBrowser;
  } catch (e) {
    g.__ccPdfBrowser = undefined;
    const msg = (e as Error).message;
    if (/Could not find Chrome|Browser was not found/i.test(msg))
      throw new UserFacingError("ยังไม่ได้ติดตั้ง Chrome สำหรับสร้าง PDF บนเซิร์ฟเวอร์ — แจ้งผู้ดูแลระบบ", 503);
    const ref = logInternal("pdf.launch", e);
    throw new UserFacingError(`เปิด Chrome สำหรับสร้าง PDF ไม่ได้ (รหัสอ้างอิง ${ref})`, 503);
  }
}

export function internalOrigin() {
  return (process.env.PDF_BASE_URL || `http://127.0.0.1:${process.env.PORT || 3000}`).replace(/\/+$/, "");
}

/**
 * path = หน้าพิมพ์ เช่น /control-company/print/quotations/<id> · sessionToken = cookie admin_session ของผู้ใช้
 * userKey = id ผู้ใช้ (ใช้จำกัดจำนวนครั้งต่อผู้ใช้)
 */
export async function renderPrintPdf(path: string, sessionToken: string, userKey: string): Promise<Uint8Array> {
  if (!path.startsWith("/control-company/print/")) throw new UserFacingError("Invalid print path", 400);
  takeRate(userKey);
  await acquire();
  try {
    const origin = internalOrigin();
    const browser = await getBrowser();
    const context = await browser.createBrowserContext(); // incognito: cookie jar แยกต่อคำขอ
    try {
      await context.setCookie({
        name: SESSION_COOKIE,
        value: sessionToken,
        domain: new URL(origin).hostname,
        path: "/",
        httpOnly: true,
        sameSite: "Lax",
      });
      const page = await context.newPage();
      await page.setRequestInterception(true);
      page.on("request", (r) => {
        if (r.isInterceptResolutionHandled()) return;
        const url = r.url();
        let allowed = url.startsWith("data:") || url.startsWith("blob:");
        if (!allowed) {
          try {
            allowed = new URL(url).origin === origin;
          } catch {
            allowed = false;
          }
        }
        if (allowed) r.continue().catch(() => {});
        else r.abort("blockedbyclient").catch(() => {});
      });
      // preview=1 → หน้าพิมพ์ไม่สั่ง window.print() และไม่เรียกบันทึกซ้ำ
      const res = await page.goto(`${origin}${path}?preview=1`, { waitUntil: "load", timeout: 30_000 });
      if (!res || res.status() >= 400) throw new UserFacingError(`เปิดหน้าพิมพ์ไม่ได้ (HTTP ${res?.status() ?? "-"})`, 502);
      // รอเนื้อหาเอกสารจริง (หัวกระดาษ) แทนข้อความ "กำลังโหลด..." แล้วรอฟอนต์
      await page.waitForSelector(".sheet .lh", { timeout: 20_000 });
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await page.addStyleTag({ content: "nextjs-portal{display:none!important}" }); // ปุ่ม dev tools ตอน next dev
      return await page.pdf({ format: "A4", preferCSSPageSize: true, printBackground: true });
    } finally {
      await context.close().catch(() => {}); // ปิด context = ทิ้ง cookie session และทุกหน้า
    }
  } finally {
    release();
  }
}
