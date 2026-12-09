import { adminApi } from "@/lib/admin-api";
import { ENQUIRY_LIMITS } from "@/lib/enquiries";
import { prisma } from "@/lib/prisma";

// ดาวน์โหลดไฟล์แนบ (เฉพาะผู้ดูแล) ?inline=1 = เปิดดูในเบราว์เซอร์ (รูป/วิดีโอ)
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await adminApi("enquiries", "view");
  if (g.denied) return g.denied;
  const { id } = await params;
  const file = await prisma.enquiryFile.findUnique({ where: { id } });
  if (!file) return new Response("Not found", { status: 404 });
  // ไฟล์เก่า (ก่อนตรวจชนิดไฟล์จริง) อาจมี mime/ชื่อที่ผู้ส่งกำหนดเอง → เปิดดูในเบราว์เซอร์ได้เฉพาะชนิดที่อนุญาต
  // ชนิดอื่นส่งเป็น application/octet-stream แบบดาวน์โหลดเท่านั้น
  const allowed = (ENQUIRY_LIMITS.types as readonly string[]).includes(file.mime);
  const inline = allowed && new URL(req.url).searchParams.get("inline") === "1";
  const name = encodeURIComponent(file.name);
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": allowed ? file.mime : "application/octet-stream",
      "Content-Length": String(file.size),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${name}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
