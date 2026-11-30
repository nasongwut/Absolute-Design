import { prisma } from "@/lib/prisma";
import { dataImageResponse, isId } from "@/lib/site/data-image";

// รูปปกบทความแบบเก่า (data URL) → ไฟล์รูป (เฉพาะบทความที่เผยแพร่)
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) return new Response("Not found", { status: 404 });
  const c = await prisma.content.findFirst({ where: { id, status: "published" }, select: { coverUrl: true } });
  return dataImageResponse(c?.coverUrl);
}
