import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { PRODUCTS_TAG } from "@/lib/site/products";
import { actorOf, adminApi } from "@/lib/admin-api";
import { audit, fieldsOf } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { parseCategoryInput } from "@/lib/products";
import { nameTaken, toCategory } from "@/lib/repo/catalog";

const bad = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });

type Ctx = { params: Promise<{ id: string }> };
const withCount = { _count: { select: { products: true } } } as const;

export async function PATCH(req: Request, { params }: Ctx) {
  const auth = await adminApi("products", "edit");
  if (auth.denied) return auth.denied;
  const { id } = await params;
  const category = await prisma.category.findUnique({ where: { id } });
  if (!category) return bad("ไม่พบกลุ่มสินค้า", 404);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("ข้อมูลไม่ถูกต้อง");
  const parsed = parseCategoryInput({ ...category, ...body });
  if (!parsed.ok) return bad(parsed.message);
  if (await prisma.category.findFirst({ where: { ...nameTaken(parsed.data.name), id: { not: id } } }))
    return bad("มีกลุ่มสินค้าชื่อนี้แล้ว");

  if (await prisma.category.findFirst({ where: { slug: parsed.data.slug, id: { not: id } } }))

    return bad("ลิงก์ (slug) นี้ถูกใช้แล้ว กรุณาตั้งใหม่");

  const updated = await prisma.category.update({ where: { id }, data: parsed.data, include: withCount });
  await audit("category.update", { actor: actorOf(auth.admin), target: id, detail: { name: updated.name, fields: fieldsOf(body) } });
  revalidateTag(PRODUCTS_TAG, { expire: 0 }); // หน้าเว็บ /products อัปเดตทันที
  return NextResponse.json(toCategory(updated));
}

// ลบกลุ่มแล้ว สินค้าในกลุ่มจะกลายเป็น "ไม่มีกลุ่ม" (onDelete: SetNull ไม่ลบสินค้า)
export async function DELETE(_req: Request, { params }: Ctx) {
  const auth = await adminApi("products", "delete");
  if (auth.denied) return auth.denied;
  const { id } = await params;
  const moved = await prisma.product.count({ where: { categoryId: id } });
  const before = await prisma.category.findUnique({ where: { id }, select: { name: true, slug: true } });
  const r = await prisma.category.deleteMany({ where: { id } });
  if (r.count === 0) return bad("ไม่พบกลุ่มสินค้า", 404);
  await audit("category.delete", { actor: actorOf(auth.admin), target: id, detail: { ...before } });
  revalidateTag(PRODUCTS_TAG, { expire: 0 }); // หน้าเว็บ /products อัปเดตทันที
  return NextResponse.json({ ok: true, moved });
}
