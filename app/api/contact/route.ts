import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ENQUIRY_LIMITS } from "@/lib/enquiries";

// รับข้อความจากแบบฟอร์มหน้า "ติดต่อเรา" (ไม่ต้องล็อกอิน)
// body: { name, phone, topic, message, locale, website (ช่องดักบอต ต้องว่าง), attachments: [{ name, type, data(base64) }] }
const fail = (message: string, status = 400) => NextResponse.json({ ok: false, message }, { status });

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return fail("invalid");

  // บอตมักกรอกทุกช่อง รวมถึงช่องที่ซ่อนไว้ → ตอบว่าสำเร็จแต่ไม่บันทึก
  if (String(body.website ?? "").trim()) return NextResponse.json({ ok: true });

  const name = String(body.name ?? "").trim().slice(0, 200);
  const phone = String(body.phone ?? "").trim().slice(0, 50);
  const topic = String(body.topic ?? "").trim().slice(0, 200);
  const message = String(body.message ?? "").trim().slice(0, 4500);
  const locale = body.locale === "en" ? "en" : "th";
  if (!name || !phone || !message) return fail("missing fields");
  if (!/^[+\d][\d\s\-()]{5,30}$/.test(phone)) return fail("invalid phone");

  // กันส่งถี่: ไม่เกิน 5 ครั้งต่อ 10 นาทีต่อ IP
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
  if (ip) {
    const recent = await prisma.enquiry.count({ where: { ip, createdAt: { gt: new Date(Date.now() - 10 * 60_000) } } });
    if (recent >= 5) return fail("too many requests", 429);
  }

  const raw = Array.isArray(body.attachments) ? body.attachments : [];
  if (raw.length > ENQUIRY_LIMITS.maxFiles) return fail("too many files");
  const files: { name: string; mime: string; size: number; data: Uint8Array<ArrayBuffer> }[] = [];
  let total = 0;
  for (const a of raw) {
    const mime = String(a?.type ?? "");
    if (!ENQUIRY_LIMITS.types.includes(mime)) return fail("unsupported file");
    const data = Buffer.from(String(a?.data ?? ""), "base64");
    if (!data.length || data.length > ENQUIRY_LIMITS.maxFileBytes) return fail("file too large");
    total += data.length;
    if (total > ENQUIRY_LIMITS.maxTotalBytes) return fail("files too large");
    files.push({ name: String(a?.name ?? "file").slice(0, 200), mime, size: data.length, data: Uint8Array.from(data) });
  }

  await prisma.enquiry.create({
    data: { name, phone, topic, message, locale, ip, files: { create: files } },
  });
  return NextResponse.json({ ok: true });
}
