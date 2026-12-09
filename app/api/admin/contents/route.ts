import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { NEWS_TAG } from "@/lib/site/news";
import { actorOf, adminApi } from "@/lib/admin-api";
import { audit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { parseContentInput } from "@/lib/contents";
import { toContent } from "@/lib/repo/catalog";

const bad = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });

export async function GET() {
  const auth = await adminApi("contents", "view");
  if (auth.denied) return auth.denied;
  const list = await prisma.content.findMany({ orderBy: { updatedAt: "desc" } });
  return NextResponse.json(list.map(toContent));
}

export async function POST(req: Request) {
  const auth = await adminApi("contents", "create");
  if (auth.denied) return auth.denied;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("ข้อมูลไม่ถูกต้อง");

  const parsed = parseContentInput(body);
  if (!parsed.ok) return bad(parsed.message);
  const input = parsed.data;
  if (await prisma.content.findUnique({ where: { slug: input.slug } }))
    return bad("ลิงก์ (slug) นี้ถูกใช้แล้ว");
  if (input.categoryId && !(await prisma.contentCategory.findUnique({ where: { id: input.categoryId } })))
    return bad("ไม่พบกลุ่มเนื้อหาที่เลือก");

  const content = await prisma.content.create({
    data: { ...input, publishedAt: input.status === "published" ? new Date() : null },
  });
  await audit("content.create", { actor: actorOf(auth.admin), target: content.id, detail: { slug: content.slug, status: content.status } });
  revalidateTag(NEWS_TAG, { expire: 0 }); // หน้าเว็บอัปเดตทันที
  return NextResponse.json(toContent(content), { status: 201 });
}
