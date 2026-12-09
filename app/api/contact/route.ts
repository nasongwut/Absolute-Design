import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { purgeExpiredEnquiries } from "@/lib/site/retention";
import { ENQUIRY_LIMITS } from "@/lib/enquiries";
import { clientIpFrom } from "@/lib/request-ip";
import { safeFileName, sniffMime } from "@/lib/site/file-sniff";
import { isSameOrigin } from "@/lib/site/same-origin";
import { turnstileMode, verifyTurnstile } from "@/lib/site/turnstile";

// รับข้อความจากแบบฟอร์มหน้า "ติดต่อเรา" (ไม่ต้องล็อกอิน)
// body (JSON): { name, phone, topic, message, locale, website (ช่องดักบอต ต้องว่าง), turnstileToken?, attachments: [{ name, type, data(base64) }] }
// ชั้นป้องกันสแปม/ฐานข้อมูลเต็ม:
//  1) ต้องเป็น JSON และมาจากหน้าเว็บเราเอง (Origin / Sec-Fetch-Site)
//  2) ตรวจจำนวนแบบเร็ว (ต่อ IP + รวมทั้งเว็บ) ก่อนอ่าน body — ไม่เปลืองหน่วยความจำกับคำขอที่จะถูกปฏิเสธอยู่แล้ว
//  3) honeypot (ช่อง website)
//  4) Cloudflare Turnstile (lib/site/turnstile.ts): ตั้งครบ = ตรวจทุกครั้ง (success + hostname + action)
//     ตั้ง site key แต่ไม่มี secret = ปฏิเสธทุกคำขอ (fail closed) · ไม่ได้ตั้งเลย = ข้าม (production เตือนใน log)
//  5) ต่อ IP (clientIpFrom — ปลอม X-Forwarded-For ไม่ได้): ไม่เกิน 5 ครั้ง / 10 นาที
//  6) เพดานรวมทั้งเว็บ (นับจากฐานข้อมูล ใช้ได้แม้มีหลาย process): 60 ข้อความ / ชั่วโมง และไฟล์แนบรวม 300 MB / 24 ชม.
//     นับซ้ำและบันทึกภายใน transaction ที่ถือ advisory lock → คำขอพร้อมกันหลายรายการเกินเพดานไม่ได้
//  7) ไฟล์แนบที่เก็บไว้ทั้งหมดเกิน 5 GB → ยังรับข้อความ แต่ไม่เก็บไฟล์แนบ และแจ้งให้ส่งไฟล์ทาง LINE/อีเมล
//  8) ไฟล์แนบตรวจจากเนื้อไฟล์จริง (magic bytes) ตั้งชื่อใหม่ตามชนิดที่ตรวจได้
const PER_IP = { max: 5, windowMs: 10 * 60_000 };
const GLOBAL = { maxPerHour: 60, maxBytesPerDay: 300 * 1024 * 1024, maxStoredBytes: 5 * 1024 ** 3 };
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
const FILES_DROPPED = {
  th: "ได้รับข้อความของคุณแล้ว แต่ขณะนี้ระบบไม่สามารถรับไฟล์แนบได้ กรุณาส่งรูปหรือวิดีโอทาง LINE หรืออีเมลแทน ทีมงานจะติดต่อกลับโดยเร็วที่สุด",
  en: "We have received your message, but we cannot accept attachments right now. Please send your photos or videos via LINE or email instead. Our team will contact you shortly.",
};
// ตั้ง NEXT_PUBLIC_TURNSTILE_SITE_KEY แต่ไม่มี TURNSTILE_SECRET_KEY (ผู้ดูแลต้องแก้ .env) — ยังไม่รู้ภาษาเพราะยังไม่อ่าน body
const MISCONFIG =
  "ระบบยืนยันตัวตนตั้งค่าไม่ครบ ไม่สามารถส่งข้อความได้ในขณะนี้ กรุณาโทรหรือติดต่อเราทาง LINE แทน / Verification is not configured. Please call us or contact us via LINE instead.";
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

  // ตั้งค่า Turnstile ไม่ครบ → ปฏิเสธ (fail closed) ดีกว่าข้ามการตรวจเงียบ ๆ
  const captchaMode = turnstileMode();
  if (captchaMode === "misconfig") return fail(MISCONFIG, 503);

  // 2) ตรวจจำนวนแบบเร็วก่อนอ่าน body (ภาษายังไม่รู้ → ใช้ภาษาจาก Accept-Language)
  const ip = clientIpFrom(req.headers) || null;
  const early = /^en\b/i.test(req.headers.get("accept-language") ?? "") ? "en" : "th";
  const overLimit = await checkCaps(prisma, ip, Date.now());
  if (overLimit) return fail((overLimit === "ip" ? TOO_OFTEN : BUSY)[early], 429);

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

  // 3) บอตมักกรอกทุกช่อง รวมถึงช่องที่ซ่อนไว้ → ตอบว่าสำเร็จแต่ไม่บันทึก
  if (String(body.website ?? "").trim()) return NextResponse.json({ ok: true });

  const name = String(body.name ?? "").trim().slice(0, 200);
  const phone = String(body.phone ?? "").trim().slice(0, 50);
  const topic = String(body.topic ?? "").trim().slice(0, 200);
  const message = String(body.message ?? "").trim().slice(0, 4500);
  if (!name || !phone || !message) return fail("missing fields");
  if (!/^[+\d][\d\s\-()]{5,30}$/.test(phone)) return fail("invalid phone");

  const list = Array.isArray(body.attachments) ? (body.attachments as unknown[]) : [];
  if (list.length > ENQUIRY_LIMITS.maxFiles) return fail("too many files");

  // 4) CAPTCHA (เมื่อเปิดใช้): token ต้องออกให้ host นี้และ action ของฟอร์มนี้
  if (captchaMode === "on") {
    const host = req.headers.get("host") || new URL(req.url).host;
    if (!(await verifyTurnstile(String(body.turnstileToken ?? ""), ip ?? "", host))) return fail(CAPTCHA[locale], 400);
  }

  // 8) ไฟล์แนบ: ตรวจเนื้อไฟล์จริง ไม่เชื่อ type/ชื่อไฟล์ที่ผู้ส่งกำหนด
  const files: { name: string; mime: string; size: number; data: Buffer<ArrayBuffer> }[] = [];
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
    // ใช้ Buffer ตรง ๆ (ไม่คัดลอกซ้ำ)
    files.push({ name: safeFileName(String(a.name ?? ""), mime), mime, size: data.length, data });
  }

  // 5) + 6) + 7) นับซ้ำและบันทึกใน transaction เดียว ถือ advisory lock ระหว่างนั้น
  // → คำขอพร้อมกันต้องรอคิวกัน จึงเกินเพดานไม่ได้ (lock ปลดเองเมื่อ transaction จบ ใช้ได้แม้หลาย process)
  const result = await prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('enquiry-cap'))`;
      const now = Date.now();
      const over = await checkCaps(tx, ip, now);
      if (over) return over;
      let keep = files;
      if (total) {
        const [bytesToday, stored] = await Promise.all([
          tx.enquiryFile
            .aggregate({ _sum: { size: true }, where: { enquiry: { createdAt: { gt: new Date(now - 86_400_000) } } } })
            .then((r) => r._sum.size ?? 0),
          tx.enquiryFile.aggregate({ _sum: { size: true } }).then((r) => r._sum.size ?? 0),
        ]);
        if (bytesToday + total > GLOBAL.maxBytesPerDay) return "busy" as const;
        // พื้นที่เก็บไฟล์แนบรวมเต็ม → ยังรับข้อความ แต่ไม่เก็บไฟล์
        if (stored + total > GLOBAL.maxStoredBytes) keep = [];
      }
      await tx.enquiry.create({
        data: { name, phone, topic, message, locale, ip, files: { create: keep } },
      });
      return keep.length === files.length ? ("saved" as const) : ("dropped" as const);
    },
    { maxWait: 15_000, timeout: 30_000 }
  );
  if (result === "ip") return fail(TOO_OFTEN[locale], 429);
  if (result === "busy") return fail(BUSY[locale], 429);

  void purgeExpiredEnquiries(); // ลบ/ล้างข้อมูลที่เกินระยะเก็บ (PDPA)
  if (result === "dropped") {
    console.warn(`[contact] ไฟล์แนบที่เก็บไว้รวมเกิน ${GLOBAL.maxStoredBytes / 1024 ** 3} GB — รับข้อความโดยไม่เก็บไฟล์แนบ`);
    return NextResponse.json({ ok: true, filesDropped: true, message: FILES_DROPPED[locale] });
  }
  return NextResponse.json({ ok: true });
}

// เพดานจำนวนข้อความ: คืน "ip" (ส่งบ่อยเกิน) / "busy" (ทั้งเว็บเกิน) / null (ผ่าน)
type Db = Pick<typeof prisma, "enquiry">;
async function checkCaps(db: Db, ip: string | null, now: number): Promise<"ip" | "busy" | null> {
  const [recentByIp, lastHour] = await Promise.all([
    ip ? db.enquiry.count({ where: { ip, createdAt: { gt: new Date(now - PER_IP.windowMs) } } }) : Promise.resolve(0),
    db.enquiry.count({ where: { createdAt: { gt: new Date(now - 3_600_000) } } }),
  ]);
  if (recentByIp >= PER_IP.max) return "ip";
  if (lastHour >= GLOBAL.maxPerHour) return "busy";
  return null;
}
