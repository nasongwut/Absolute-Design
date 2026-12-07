import { controlApiDenied } from "@/lib/control/session";
import { downloadFile } from "@/lib/control/graph";
import { prisma } from "@/lib/control/db";

// GET /api/files/{driveItemId}/download → stream ไฟล์จาก SharePoint ผ่าน server
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await controlApiDenied("view");
  if (denied) return denied;
  const { id } = await params;
  try {
    const meta = await prisma.file.findUnique({ where: { driveItemId: id } });
    const res = await downloadFile(id);
    const name = meta?.name ?? id;
    return new Response(res.body, {
      headers: {
        "Content-Type": res.headers.get("content-type") ?? "application/octet-stream",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
      },
    });
  } catch (e) {
    const msg = (e as Error).message;
    return Response.json({ error: msg }, { status: msg.startsWith("Forbidden") ? 403 : 500 });
  }
}
