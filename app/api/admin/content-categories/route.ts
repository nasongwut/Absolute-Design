import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { NEWS_TAG } from "@/lib/site/news";
import { actorOf, adminApi } from "@/lib/admin-api";
import { audit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { parseContentCategoryInput } from "@/lib/contents";
import { nameTaken, toContentCategory } from "@/lib/repo/catalog";

const bad = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });

const withCount = { _count: { select: { contents: true } } } as const;

export async function GET() {
  const auth = await adminApi("contents", "view");
  if (auth.denied) return auth.denied;
  const list = await prisma.contentCategory.findMany({ orderBy: { createdAt: "asc" }, include: withCount });
  return NextResponse.json(list.map(toContentCategory));
}

export async function POST(req: Request) {
  const auth = await adminApi("contents", "create");
  if (auth.denied) return auth.denied;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("ข้อมูลไม่ถูกต้อง");

  const parsed = parseContentCategoryInput(body);
  if (!parsed.ok) return bad(parsed.message);
  if (await prisma.contentCategory.findFirst({ where: nameTaken(parsed.data.name) }))
    return bad("มีกลุ่มเนื้อหาชื่อนี้แล้ว");

  if (await prisma.contentCategory.findFirst({ where: { slug: parsed.data.slug } }))

    return bad("ลิงก์ (slug) นี้ถูกใช้แล้ว กรุณาตั้งใหม่");

  const c = await prisma.contentCategory.create({ data: parsed.data, include: withCount });
  await audit("content_category.create", { actor: actorOf(auth.admin), target: c.id, detail: { name: c.name, slug: c.slug } });
  revalidateTag(NEWS_TAG, { expire: 0 }); // หน้าเว็บอัปเดตทันที
  return NextResponse.json(toContentCategory(c), { status: 201 });
}
