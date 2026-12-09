import { controlApiDenied } from "@/lib/control/session";
import { downloadFile } from "@/lib/control/graph";
import { prisma } from "@/lib/control/db";
import { errorJson } from "@/lib/control/errors";

// GET /api/control-company/files/{driveItemId}/download → stream ไฟล์จาก SharePoint (หรือฐานข้อมูล media_*) ผ่าน server
// ดาวน์โหลดได้เฉพาะไฟล์ที่ระบบรู้จัก (มีในตาราง cc_files) และอยู่ใต้ Root path เท่านั้น
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await controlApiDenied("view");
  if (denied) return denied;
  const { id } = await params;
  if (!id || id.length > 200) return Response.json({ error: "ไม่พบไฟล์" }, { status: 404 });
  try {
    const meta = await prisma.file.findUnique({ where: { driveItemId: id }, select: { name: true } });
    if (!meta) return Response.json({ error: "ไม่พบไฟล์" }, { status: 404 });
    const res = await downloadFile(id);
    return new Response(res.body, {
      headers: {
        "Content-Type": res.headers.get("content-type") ?? "application/octet-stream",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(meta.name)}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    return errorJson("files.download", e);
  }
}
