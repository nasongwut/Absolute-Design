import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { parseServiceGroupInput } from "@/lib/services";
import { nameTaken, toServiceGroup } from "@/lib/repo/catalog";

const bad = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });

const withCount = { _count: { select: { services: true } } } as const;

export async function GET() {
  if (!(await isAdmin())) return bad("Unauthorized", 401);
  const list = await prisma.serviceGroup.findMany({ orderBy: { createdAt: "asc" }, include: withCount });
  return NextResponse.json(list.map(toServiceGroup));
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return bad("Unauthorized", 401);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("ข้อมูลไม่ถูกต้อง");

  const parsed = parseServiceGroupInput(body);
  if (!parsed.ok) return bad(parsed.message);
  if (await prisma.serviceGroup.findFirst({ where: nameTaken(parsed.data.name) }))
    return bad("มีกลุ่มการให้บริการชื่อนี้แล้ว");

  const group = await prisma.serviceGroup.create({ data: parsed.data, include: withCount });
  return NextResponse.json(toServiceGroup(group), { status: 201 });
}
