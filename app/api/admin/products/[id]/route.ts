import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { PRODUCTS_TAG } from "@/lib/site/products";
import { isAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { parseProductInput } from "@/lib/products";
import { toProduct } from "@/lib/repo/catalog";
import { checkLink, ensureCcForWebProduct } from "@/lib/stock-link";

const bad = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  if (!(await isAdmin())) return bad("Unauthorized", 401);
  const { id } = await params;
  const product = await prisma.product.findUnique({ where: { id } });
  if (!product) return bad("ไม่พบสินค้า", 404);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("ข้อมูลไม่ถูกต้อง");

  // ส่งมาเฉพาะบางฟิลด์ได้ (เช่น { isActive: false }) ที่เหลือใช้ค่าเดิม
  const parsed = parseProductInput({ ...toProduct(product), ...body });
  if (!parsed.ok) return bad(parsed.message);
  const input = parsed.data;
  if (await prisma.product.findFirst({ where: { sku: input.sku, id: { not: id } } }))
    return bad("รหัสสินค้า (SKU) นี้ถูกใช้แล้ว");
  if (input.categoryId && !(await prisma.category.findUnique({ where: { id: input.categoryId } })))
    return bad("ไม่พบกลุ่มสินค้าที่เลือก");

  if (await prisma.product.findFirst({ where: { slug: input.slug, id: { not: id } } }))

    return bad("ลิงก์ (slug) นี้ถูกใช้แล้ว กรุณาตั้งใหม่");

  // ผูก Part No. → สต็อกมาจากระบบควบคุมบริษัท (ไม่ใช้ค่าที่กรอก)
  if (input.ccProductId) {
    const link = await checkLink(input.ccProductId, input.isActive);
    if ("error" in link) return bad(link.error);
    if (await prisma.product.findFirst({ where: { ccProductId: input.ccProductId, id: { not: id } } }))
      return bad("Part No. นี้ผูกกับสินค้าอื่นบนเว็บแล้ว");
    input.stock = link.stock;
  }

  let updated = await prisma.product.update({ where: { id }, data: input });
  if (!updated.ccProductId) {
    await ensureCcForWebProduct(id); // ข้อมูลชุดเดียวกัน: ทุกสินค้าบนเว็บมี Part No.
    updated = (await prisma.product.findUnique({ where: { id } })) ?? updated;
  }
  revalidateTag(PRODUCTS_TAG, { expire: 0 }); // หน้าเว็บ /products อัปเดตทันที
  return NextResponse.json(toProduct(updated));
}

// คำสั่งซื้อเดิมที่มีสินค้านี้ยังอยู่ครบ (เก็บชื่อและราคาไว้ในรายการสั่งซื้อแล้ว)
export async function DELETE(_req: Request, { params }: Ctx) {
  if (!(await isAdmin())) return bad("Unauthorized", 401);
  const { id } = await params;
  // ลบจากเว็บ = Part No. ยังอยู่ในระบบควบคุมบริษัท แต่เปลี่ยนเป็น "เผยแพร่ไม่ได้" (ไม่สร้างกลับมาเอง)
  const linked = await prisma.product.findUnique({ where: { id }, select: { ccProductId: true } });
  if (linked?.ccProductId) await prisma.ccProduct.update({ where: { id: linked.ccProductId }, data: { publishable: false } });
  const r = await prisma.product.deleteMany({ where: { id } });
  if (r.count === 0) return bad("ไม่พบสินค้า", 404);
  revalidateTag(PRODUCTS_TAG, { expire: 0 }); // หน้าเว็บ /products อัปเดตทันที
  return NextResponse.json({ ok: true });
}
