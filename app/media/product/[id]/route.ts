import { prisma } from "@/lib/prisma";
import { dataImageResponse, isId } from "@/lib/site/data-image";

// รูปสินค้าแบบเก่า (data URL) → ไฟล์รูป
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) return new Response("Not found", { status: 404 });
  const p = await prisma.product.findFirst({ where: { id, isActive: true }, select: { imageUrl: true } });
  return dataImageResponse(p?.imageUrl);
}
