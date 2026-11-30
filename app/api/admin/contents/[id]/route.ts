import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { NEWS_TAG } from "@/lib/site/news";
import { isAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { parseContentInput } from "@/lib/contents";
import { toContent } from "@/lib/repo/catalog";

const bad = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  if (!(await isAdmin())) return bad("Unauthorized", 401);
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
  revalidateTag(NEWS_TAG, { expire: 0 }); // หน้าเว็บอัปเดตทันที
  return NextResponse.json(toContent(updated));
}

export async function DELETE(_req: Request, { params }: Ctx) {
  if (!(await isAdmin())) return bad("Unauthorized", 401);
  const { id } = await params;
  const r = await prisma.content.deleteMany({ where: { id } });
  if (r.count === 0) return bad("ไม่พบเนื้อหา", 404);
  revalidateTag(NEWS_TAG, { expire: 0 }); // หน้าเว็บอัปเดตทันที
  return NextResponse.json({ ok: true });
}
