import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { parseContentCategoryInput } from "@/lib/contents";
import { nameTaken, toContentCategory } from "@/lib/repo/catalog";

const bad = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });

const withCount = { _count: { select: { contents: true } } } as const;

export async function GET() {
  if (!(await isAdmin())) return bad("Unauthorized", 401);
  const list = await prisma.contentCategory.findMany({ orderBy: { createdAt: "asc" }, include: withCount });
  return NextResponse.json(list.map(toContentCategory));
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return bad("Unauthorized", 401);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("ข้อมูลไม่ถูกต้อง");

  const parsed = parseContentCategoryInput(body);
  if (!parsed.ok) return bad(parsed.message);
  if (await prisma.contentCategory.findFirst({ where: nameTaken(parsed.data.name) }))
    return bad("มีกลุ่มเนื้อหาชื่อนี้แล้ว");

  const c = await prisma.contentCategory.create({ data: parsed.data, include: withCount });
  return NextResponse.json(toContentCategory(c), { status: 201 });
}
