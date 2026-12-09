import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { NEWS_TAG } from "@/lib/site/news";
import { actorOf, adminApi } from "@/lib/admin-api";
import { audit, fieldsOf } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { parseContentCategoryInput } from "@/lib/contents";
import { nameTaken, toContentCategory } from "@/lib/repo/catalog";

const bad = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });

type Ctx = { params: Promise<{ id: string }> };
const withCount = { _count: { select: { contents: true } } } as const;

export async function PATCH(req: Request, { params }: Ctx) {
  const auth = await adminApi("contents", "edit");
  if (auth.denied) return auth.denied;
  const { id } = await params;
  const cat = await prisma.contentCategory.findUnique({ where: { id } });
  if (!cat) return bad("ไม่พบกลุ่มเนื้อหา", 404);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("ข้อมูลไม่ถูกต้อง");
  const parsed = parseContentCategoryInput({ ...cat, ...body });
  if (!parsed.ok) return bad(parsed.message);
  if (await prisma.contentCategory.findFirst({ where: { ...nameTaken(parsed.data.name), id: { not: id } } }))
    return bad("มีกลุ่มเนื้อหาชื่อนี้แล้ว");

  if (await prisma.contentCategory.findFirst({ where: { slug: parsed.data.slug, id: { not: id } } }))

    return bad("ลิงก์ (slug) นี้ถูกใช้แล้ว กรุณาตั้งใหม่");

  const updated = await prisma.contentCategory.update({ where: { id }, data: parsed.data, include: withCount });
  await audit("content_category.update", { actor: actorOf(auth.admin), target: id, detail: { name: updated.name, fields: fieldsOf(body) } });
  revalidateTag(NEWS_TAG, { expire: 0 }); // หน้าเว็บอัปเดตทันที
  return NextResponse.json(toContentCategory(updated));
}

// ลบกลุ่มแล้ว เนื้อหาในกลุ่มจะกลายเป็น "ไม่มีกลุ่ม" (onDelete: SetNull ไม่ลบเนื้อหา)
export async function DELETE(_req: Request, { params }: Ctx) {
  const auth = await adminApi("contents", "delete");
  if (auth.denied) return auth.denied;
  const { id } = await params;
  const moved = await prisma.content.count({ where: { categoryId: id } });
  const before = await prisma.contentCategory.findUnique({ where: { id }, select: { name: true, slug: true } });
  const r = await prisma.contentCategory.deleteMany({ where: { id } });
  if (r.count === 0) return bad("ไม่พบกลุ่มเนื้อหา", 404);
  await audit("content_category.delete", { actor: actorOf(auth.admin), target: id, detail: { ...before } });
  revalidateTag(NEWS_TAG, { expire: 0 }); // หน้าเว็บอัปเดตทันที
  return NextResponse.json({ ok: true, moved });
}
