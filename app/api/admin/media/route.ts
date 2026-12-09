import { NextResponse } from "next/server";
import { getAdmin, hasPerm } from "@/lib/admin-auth";
import { auditDenied } from "@/lib/admin-api";
import type { ModuleKey } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

// อัปโหลดรูปสำหรับหน้าเว็บ/ผลงาน เก็บในฐานข้อมูล แล้วเปิดได้ที่ /media/<id>
// (ไม่รับ SVG เพราะอาจมีสคริปต์แฝง)
const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_MEDIA_BYTES = 8 * 1024 * 1024;
// ขนาดคำขอทั้งหมด (ไฟล์ + ส่วนหัว multipart) — เกินนี้ปฏิเสธก่อนอ่าน body (A-N8)
const MAX_REQUEST_BYTES = MAX_MEDIA_BYTES + 64 * 1024;

// ตรวจชนิดไฟล์จากเนื้อไฟล์จริง ไม่เชื่อชื่อไฟล์
function sniff(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return "image/gif";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50)
    return "image/webp";
  return null;
}

// ใช้อัปโหลดรูปจากหน้าแก้ไขเว็บไซต์/ผลงาน สินค้า บริการ และเนื้อหา
// → ต้องมีสิทธิ์ "เพิ่ม" หรือ "แก้ไข" ในเมนูใดเมนูหนึ่งในนี้ (ผู้ดูอย่างเดียวอัปโหลดไม่ได้)
const UPLOAD_MODULES: ModuleKey[] = ["website", "products", "services", "contents"];

export async function POST(req: Request) {
  const admin = await getAdmin();
  if (!admin) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  if (!UPLOAD_MODULES.some((m) => hasPerm(admin, m, "create") || hasPerm(admin, m, "edit"))) {
    await auditDenied(admin, UPLOAD_MODULES.join("|"), "create|edit");
    return NextResponse.json({ message: "ไม่มีสิทธิ์อัปโหลดรูป" }, { status: 403 });
  }
  // ตรวจขนาดจาก Content-Length ก่อน req.formData() (ไม่ให้ต้องอ่านไฟล์ใหญ่ทั้งก้อนเข้าหน่วยความจำ)
  // ไม่มี Content-Length (ส่งแบบ chunked) → ไม่รับ (เบราว์เซอร์ส่ง FormData พร้อม Content-Length เสมอ)
  const len = Number(req.headers.get("content-length") ?? NaN);
  if (!Number.isFinite(len)) return NextResponse.json({ message: "ไม่ทราบขนาดไฟล์" }, { status: 411 });
  if (len > MAX_REQUEST_BYTES) return NextResponse.json({ message: "ไฟล์รูปต้องไม่เกิน 8 MB" }, { status: 413 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ message: "ไม่พบไฟล์" }, { status: 400 });
  if (file.size > MAX_MEDIA_BYTES) return NextResponse.json({ message: "ไฟล์รูปต้องไม่เกิน 8 MB" }, { status: 400 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniff(bytes);
  if (!mime || !ALLOWED.includes(mime))
    return NextResponse.json({ message: "รองรับเฉพาะรูป JPG, PNG, WebP หรือ GIF" }, { status: 400 });

  const media = await prisma.media.create({
    data: { mime, size: bytes.length, name: file.name.slice(0, 200), data: bytes },
    select: { id: true },
  });
  return NextResponse.json({ url: `/media/${media.id}` }, { status: 201 });
}
