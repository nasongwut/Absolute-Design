import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { parseServiceInput } from "@/lib/services";
import { toService } from "@/lib/repo/catalog";

const bad = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });

export async function GET() {
  if (!(await isAdmin())) return bad("Unauthorized", 401);
  const list = await prisma.service.findMany({ orderBy: { createdAt: "desc" } });
  return NextResponse.json(list.map(toService));
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return bad("Unauthorized", 401);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("ข้อมูลไม่ถูกต้อง");

  const parsed = parseServiceInput(body);
  if (!parsed.ok) return bad(parsed.message);
  const input = parsed.data;
  if (await prisma.service.findUnique({ where: { code: input.code } }))
    return bad("รหัสบริการนี้ถูกใช้แล้ว");
  if (input.groupId && !(await prisma.serviceGroup.findUnique({ where: { id: input.groupId } })))
    return bad("ไม่พบกลุ่มการให้บริการที่เลือก");

  const service = await prisma.service.create({ data: input });
  return NextResponse.json(toService(service), { status: 201 });
}
