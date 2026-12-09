import { controlApiDenied } from "@/lib/control/session";
import { prisma } from "@/lib/control/db";
import { downloadById } from "@/lib/control/graph";
import { logInternal } from "@/lib/control/errors";

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

// GET /api/control-company/customers/{id}/logo → รูปโลโก้จาก SharePoint / ฐานข้อมูล (ต้อง login + สิทธิ์ระบบควบคุมบริษัท)
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await controlApiDenied("view");
  if (denied) return denied;
  const { id } = await params;
  if (!/^[\w-]{1,64}$/.test(id)) return new Response("Not found", { status: 404 });
  const c = await prisma.customer.findUnique({ where: { id }, select: { logoDriveItemId: true } });
  if (!c?.logoDriveItemId) return new Response("Not found", { status: 404 });
  try {
    const res = await downloadById(c.logoDriveItemId);
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    return new Response(res.body, {
      headers: {
        // เสิร์ฟเป็นรูปเท่านั้น — ชนิดอื่นส่งเป็น octet-stream (เบราว์เซอร์ไม่ตีความเป็น HTML/สคริปต์)
        "Content-Type": IMAGE_TYPES.has(type) ? type : "application/octet-stream",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        // ?v= เปลี่ยนทุกครั้งที่อัปโหลดใหม่ · private = ไม่เก็บใน cache กลาง
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (e) {
    logInternal("customer.logo", e);
    return new Response("Logo unavailable", { status: 502 });
  }
}
