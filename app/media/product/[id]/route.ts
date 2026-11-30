import { prisma } from "@/lib/prisma";

// รูปสินค้าแบบเก่าที่เก็บเป็น data URL ในฐานข้อมูล → ส่งเป็นไฟล์รูป (หน้าเว็บไม่ต้องฝังรูปทั้งก้อนใน HTML)
// ?v=<updatedAt> ทำให้แคชได้ยาว และได้รูปใหม่ทันทีเมื่อแก้สินค้า
const DATA_URL = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/;

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-z0-9]{10,40}$/i.test(id)) return new Response("Not found", { status: 404 });
  const p = await prisma.product.findFirst({ where: { id, isActive: true }, select: { imageUrl: true } });
  const m = p?.imageUrl.match(DATA_URL);
  if (!m) return new Response("Not found", { status: 404 });
  const bytes = Buffer.from(m[2], "base64");
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": m[1],
      "Content-Length": String(bytes.length),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
