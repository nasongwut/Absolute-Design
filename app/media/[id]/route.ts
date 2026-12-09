import { prisma } from "@/lib/prisma";

// รูปที่อัปโหลดจากหลังบ้าน (ไฟล์ไม่เปลี่ยนแล้ว แคชได้ยาว)
// เสิร์ฟเฉพาะไฟล์สาธารณะ (isPublic) — ไฟล์ภายในของระบบควบคุมบริษัท (isPublic = false) ดาวน์โหลดผ่าน route ที่ตรวจสิทธิ์เท่านั้น
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-z0-9]{10,40}$/i.test(id)) return new Response("Not found", { status: 404 });
  const media = await prisma.media.findFirst({ where: { id, isPublic: true } });
  if (!media) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(media.data), {
    headers: {
      "Content-Type": media.mime,
      "Content-Length": String(media.size),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
