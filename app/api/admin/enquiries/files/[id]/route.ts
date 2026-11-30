import { getAdminWith } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

// ดาวน์โหลดไฟล์แนบ (เฉพาะผู้ดูแล) ?inline=1 = เปิดดูในเบราว์เซอร์ (รูป/วิดีโอ)
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getAdminWith("enquiries", "view"))) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  const file = await prisma.enquiryFile.findUnique({ where: { id } });
  if (!file) return new Response("Not found", { status: 404 });
  const inline = new URL(req.url).searchParams.get("inline") === "1";
  const name = encodeURIComponent(file.name);
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.mime,
      "Content-Length": String(file.size),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${name}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
