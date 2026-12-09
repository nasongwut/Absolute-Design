import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { SERVICES_TAG } from "@/lib/site/services";
import { actorOf, adminApi } from "@/lib/admin-api";
import { audit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { parseServiceGroupInput } from "@/lib/services";
import { nameTaken, toServiceGroup } from "@/lib/repo/catalog";

const bad = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });

const withCount = { _count: { select: { services: true } } } as const;

export async function GET() {
  const auth = await adminApi("services", "view");
  if (auth.denied) return auth.denied;
  const list = await prisma.serviceGroup.findMany({ orderBy: { createdAt: "asc" }, include: withCount });
  return NextResponse.json(list.map(toServiceGroup));
}

export async function POST(req: Request) {
  const auth = await adminApi("services", "create");
  if (auth.denied) return auth.denied;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("ข้อมูลไม่ถูกต้อง");

  const parsed = parseServiceGroupInput(body);
  if (!parsed.ok) return bad(parsed.message);
  if (await prisma.serviceGroup.findFirst({ where: nameTaken(parsed.data.name) }))
    return bad("มีกลุ่มการให้บริการชื่อนี้แล้ว");

  if (await prisma.serviceGroup.findFirst({ where: { slug: parsed.data.slug } }))

    return bad("ลิงก์ (slug) นี้ถูกใช้แล้ว กรุณาตั้งใหม่");

  const group = await prisma.serviceGroup.create({ data: parsed.data, include: withCount });
  await audit("service_group.create", { actor: actorOf(auth.admin), target: group.id, detail: { name: group.name, slug: group.slug } });
  revalidateTag(SERVICES_TAG, { expire: 0 }); // หน้าเว็บอัปเดตทันที
  return NextResponse.json(toServiceGroup(group), { status: 201 });
}
