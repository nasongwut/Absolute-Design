import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { NEWS_TAG } from "@/lib/site/news";
import { actorOf, adminApi } from "@/lib/admin-api";
import { audit, fieldsOf } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { parseContentInput } from "@/lib/contents";
import { toContent } from "@/lib/repo/catalog";

const bad = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const auth = await adminApi("contents", "edit");
  if (auth.denied) return auth.denied;
  const { id } = await params;
  const content = await prisma.content.findUnique({ where: { id } });
  if (!content) return bad("ไม่พบเนื้อหา", 404);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("ข้อมูลไม่ถูกต้อง");

  // ส่งมาเฉพาะบางฟิลด์ได้ (เช่น { status: "published" }) ที่เหลือใช้ค่าเดิม
  const parsed = parseContentInput({ ...toContent(content), ...body });
  if (!parsed.ok) return bad(parsed.message);
  const input = parsed.data;
  if (await prisma.content.findFirst({ where: { slug: input.slug, id: { not: id } } }))
    return bad("ลิงก์ (slug) นี้ถูกใช้แล้ว");
  if (input.categoryId && !(await prisma.contentCategory.findUnique({ where: { id: input.categoryId } })))
    return bad("ไม่พบกลุ่มเนื้อหาที่เลือก");

  // เผยแพร่ครั้งแรก = บันทึกเวลาเผยแพร่, กลับเป็นฉบับร่าง = ล้างเวลา
  const publishedAt =
    input.status === "draft" ? null : (content.publishedAt ?? new Date());
  const updated = await prisma.content.update({ where: { id }, data: { ...input, publishedAt } });
  await audit("content.update", { actor: actorOf(auth.admin), target: id, detail: { slug: updated.slug, status: updated.status, fields: fieldsOf(body) } });
  revalidateTag(NEWS_TAG, { expire: 0 }); // หน้าเว็บอัปเดตทันที
  return NextResponse.json(toContent(updated));
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const auth = await adminApi("contents", "delete");
  if (auth.denied) return auth.denied;
  const { id } = await params;
  const before = await prisma.content.findUnique({ where: { id }, select: { title: true, slug: true } });
  const r = await prisma.content.deleteMany({ where: { id } });
  if (r.count === 0) return bad("ไม่พบเนื้อหา", 404);
  await audit("content.delete", { actor: actorOf(auth.admin), target: id, detail: { ...before } });
  revalidateTag(NEWS_TAG, { expire: 0 }); // หน้าเว็บอัปเดตทันที
  return NextResponse.json({ ok: true });
}
