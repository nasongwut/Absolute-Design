import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { PRODUCTS_TAG } from "@/lib/site/products";
import { actorOf, adminApi } from "@/lib/admin-api";
import { audit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { parseCategoryInput } from "@/lib/products";
import { nameTaken, toCategory } from "@/lib/repo/catalog";

const bad = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });

const withCount = { _count: { select: { products: true } } } as const;

export async function GET() {
  const auth = await adminApi("products", "view");
  if (auth.denied) return auth.denied;
  const list = await prisma.category.findMany({ orderBy: { createdAt: "asc" }, include: withCount });
  return NextResponse.json(list.map(toCategory));
}

export async function POST(req: Request) {
  const auth = await adminApi("products", "create");
  if (auth.denied) return auth.denied;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("ข้อมูลไม่ถูกต้อง");

  const parsed = parseCategoryInput(body);
  if (!parsed.ok) return bad(parsed.message);
  if (await prisma.category.findFirst({ where: nameTaken(parsed.data.name) }))
    return bad("มีกลุ่มสินค้าชื่อนี้แล้ว");

  if (await prisma.category.findFirst({ where: { slug: parsed.data.slug } }))

    return bad("ลิงก์ (slug) นี้ถูกใช้แล้ว กรุณาตั้งใหม่");

  const category = await prisma.category.create({ data: parsed.data, include: withCount });
  await audit("category.create", { actor: actorOf(auth.admin), target: category.id, detail: { name: category.name, slug: category.slug } });
  revalidateTag(PRODUCTS_TAG, { expire: 0 }); // หน้าเว็บ /products อัปเดตทันที
  return NextResponse.json(toCategory(category), { status: 201 });
}
