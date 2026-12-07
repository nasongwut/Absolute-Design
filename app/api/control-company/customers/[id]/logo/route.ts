import { controlApiDenied } from "@/lib/control/session";
import { prisma } from "@/lib/control/db";
import { downloadById } from "@/lib/control/graph";


// GET /api/customers/{id}/logo → รูปโลโก้จาก SharePoint (ต้อง login + สิทธิ์ระบบควบคุมบริษัท)
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await controlApiDenied("view");
  if (denied) return denied;
  const { id } = await params;
  const c = await prisma.customer.findUnique({ where: { id }, select: { logoDriveItemId: true } });
  if (!c?.logoDriveItemId) return new Response("Not found", { status: 404 });
  try {
    const res = await downloadById(c.logoDriveItemId);
    return new Response(res.body, {
      headers: {
        "Content-Type": res.headers.get("content-type") ?? "image/jpeg",
        // ?v= เปลี่ยนทุกครั้งที่อัปโหลดใหม่ จึง cache ได้นาน
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch (e) {
    console.error(e);
    return new Response("Logo unavailable", { status: 502 });
  }
}
