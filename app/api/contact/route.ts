import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { purgeExpiredEnquiries } from "@/lib/site/retention";
import { ENQUIRY_LIMITS } from "@/lib/enquiries";
import { clientIpFrom } from "@/lib/request-ip";
import { safeFileName, sniffMime } from "@/lib/site/file-sniff";
import { isSameOrigin } from "@/lib/site/same-origin";
import { verifyTurnstile } from "@/lib/site/turnstile";

// รับข้อความจากแบบฟอร์มหน้า "ติดต่อเรา" (ไม่ต้องล็อกอิน)
// body (JSON): { name, phone, topic, message, locale, website (ช่องดักบอต ต้องว่าง), turnstileToken?, attachments: [{ name, type, data(base64) }] }
// ชั้นป้องกันสแปม/ฐานข้อมูลเต็ม:
//  1) ต้องเป็น JSON และมาจากหน้าเว็บเราเอง (Origin / Sec-Fetch-Site)
//  2) honeypot (ช่อง website)
//  3) Cloudflare Turnstile — เฉพาะเมื่อตั้ง TURNSTILE_SECRET_KEY (ดู lib/site/turnstile.ts) ไม่ตั้ง = ข้าม
//  4) ต่อ IP (clientIpFrom — ปลอม X-Forwarded-For ไม่ได้): ไม่เกิน 5 ครั้ง / 10 นาที
//  5) เพดานรวมทั้งเว็บ (นับจากฐานข้อมูล ใช้ได้แม้มีหลาย process): 60 ข้อความ / ชั่วโมง และไฟล์แนบรวม 300 MB / 24 ชม.
//  6) ไฟล์แนบตรวจจากเนื้อไฟล์จริง (magic bytes) ตั้งชื่อใหม่ตามชนิดที่ตรวจได้
const PER_IP = { max: 5, windowMs: 10 * 60_000 };
const GLOBAL = { maxPerHour: 60, maxBytesPerDay: 300 * 1024 * 1024 };
// base64 ใหญ่กว่าไฟล์จริง ~4/3 + ข้อความ/โครง JSON
const MAX_BODY_BYTES = Math.ceil((ENQUIRY_LIMITS.maxTotalBytes * 4) / 3) + 64 * 1024;

const fail = (message: string, status = 400) => NextResponse.json({ ok: false, message }, { status });

// ข้อความที่แสดงให้ผู้ใช้เห็นเมื่อถูกจำกัด (ฟอร์มแสดง message ของคำตอบ 429)
const BUSY = {
  th: "ขณะนี้มีผู้ส่งข้อความเข้ามาจำนวนมาก กรุณาโทรหรือติดต่อเราทาง LINE แทน ขออภัยในความไม่สะดวก",
  en: "We are receiving too many messages right now. Please call us or contact us via LINE instead. Sorry for the inconvenience.",
};
const TOO_OFTEN = {
  th: "คุณส่งข้อความบ่อยเกินไป กรุณารอสักครู่ หรือโทร/ติดต่อเราทาง LINE แทน",
  en: "You have sent too many messages. Please wait a while, or call us / contact us via LINE instead.",
};
const CAPTCHA = {
  th: "ยืนยันว่าไม่ใช่โปรแกรมอัตโนมัติไม่สำเร็จ กรุณาลองใหม่อีกครั้ง",
  en: "Verification failed. Please try again.",
};

// อ่าน body ไม่เกิน limit (ไม่เชื่อ Content-Length อย่างเดียว — อาจส่งแบบ chunked)
async function readLimited(req: Request, limit: number): Promise<string | null> {
  const declared = Number(req.headers.get("content-length") || 0);
  if (declared > limit) return null;
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function POST(req: Request) {
  // 1) ต้องเป็น JSON จากหน้าเว็บเราเอง (กันฟอร์ม HTML จากเว็บอื่น/CSRF)
  const type = (req.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (type !== "application/json") return fail("unsupported content type", 415);
  if (!isSameOrigin(req)) return fail("forbidden", 403);

  const raw = await readLimited(req, MAX_BODY_BYTES);
  if (raw === null) return fail("payload too large", 413);
  let body: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) body = parsed as Record<string, unknown>;
  } catch {
    // ไม่ใช่ JSON
  }
  if (!body) return fail("invalid");
  const locale = body.locale === "en" ? "en" : "th";

  // 2) บอตมักกรอกทุกช่อง รวมถึงช่องที่ซ่อนไว้ → ตอบว่าสำเร็จแต่ไม่บันทึก
  if (String(body.website ?? "").trim()) return NextResponse.json({ ok: true });

  const name = String(body.name ?? "").trim().slice(0, 200);
  const phone = String(body.phone ?? "").trim().slice(0, 50);
  const topic = String(body.topic ?? "").trim().slice(0, 200);
  const message = String(body.message ?? "").trim().slice(0, 4500);
  if (!name || !phone || !message) return fail("missing fields");
  if (!/^[+\d][\d\s\-()]{5,30}$/.test(phone)) return fail("invalid phone");

  const list = Array.isArray(body.attachments) ? (body.attachments as unknown[]) : [];
  if (list.length > ENQUIRY_LIMITS.maxFiles) return fail("too many files");

  // 3) CAPTCHA (เฉพาะเมื่อเปิดใช้)
  const ip = clientIpFrom(req.headers) || null;
  if (!(await verifyTurnstile(String(body.turnstileToken ?? ""), ip ?? ""))) return fail(CAPTCHA[locale], 400);

  // 6) ไฟล์แนบ: ตรวจเนื้อไฟล์จริง ไม่เชื่อ type/ชื่อไฟล์ที่ผู้ส่งกำหนด
  const files: { name: string; mime: string; size: number; data: Uint8Array<ArrayBuffer> }[] = [];
  let total = 0;
  for (const item of list) {
    const a = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
    const b64 = typeof a.data === "string" ? a.data : "";
    if (!b64 || b64.length > Math.ceil((ENQUIRY_LIMITS.maxFileBytes * 4) / 3) + 4) return fail("file too large");
    const data = Buffer.from(b64, "base64");
    if (!data.length || data.length > ENQUIRY_LIMITS.maxFileBytes) return fail("file too large");
    const mime = sniffMime(data);
    if (!mime || !ENQUIRY_LIMITS.types.includes(mime)) return fail("unsupported file");
    total += data.length;
    if (total > ENQUIRY_LIMITS.maxTotalBytes) return fail("files too large");
    files.push({ name: safeFileName(String(a.name ?? ""), mime), mime, size: data.length, data: Uint8Array.from(data) });
  }

  // 4) + 5) จำกัดจำนวน: ต่อ IP และเพดานรวมทั้งเว็บ (ตอบ 429 พร้อมข้อความให้โทร/LINE แทน)
  const now = Date.now();
  const [recentByIp, lastHour, bytesToday] = await Promise.all([
    ip ? prisma.enquiry.count({ where: { ip, createdAt: { gt: new Date(now - PER_IP.windowMs) } } }) : Promise.resolve(0),
    prisma.enquiry.count({ where: { createdAt: { gt: new Date(now - 3_600_000) } } }),
    total
      ? prisma.enquiryFile
          .aggregate({ _sum: { size: true }, where: { enquiry: { createdAt: { gt: new Date(now - 86_400_000) } } } })
          .then((r) => r._sum.size ?? 0)
      : Promise.resolve(0),
  ]);
  if (recentByIp >= PER_IP.max) return fail(TOO_OFTEN[locale], 429);
  if (lastHour >= GLOBAL.maxPerHour) return fail(BUSY[locale], 429);
  if (total && bytesToday + total > GLOBAL.maxBytesPerDay) return fail(BUSY[locale], 429);

  await prisma.enquiry.create({
    data: { name, phone, topic, message, locale, ip, files: { create: files } },
  });
  void purgeExpiredEnquiries(); // ลบ/ล้างข้อมูลที่เกินระยะเก็บ (PDPA)
  return NextResponse.json({ ok: true });
}
