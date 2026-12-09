import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { SERVICES_TAG } from "@/lib/site/services";
import { actorOf, adminApi } from "@/lib/admin-api";
import { audit, fieldsOf } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { parseServiceGroupInput } from "@/lib/services";
import { nameTaken, toServiceGroup } from "@/lib/repo/catalog";

const bad = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });

type Ctx = { params: Promise<{ id: string }> };
const withCount = { _count: { select: { services: true } } } as const;

export async function PATCH(req: Request, { params }: Ctx) {
  const auth = await adminApi("services", "edit");
  if (auth.denied) return auth.denied;
  const { id } = await params;
  const group = await prisma.serviceGroup.findUnique({ where: { id } });
  if (!group) return bad("ไม่พบกลุ่มการให้บริการ", 404);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("ข้อมูลไม่ถูกต้อง");
  const parsed = parseServiceGroupInput({ ...group, ...body });
  if (!parsed.ok) return bad(parsed.message);
  if (await prisma.serviceGroup.findFirst({ where: { ...nameTaken(parsed.data.name), id: { not: id } } }))
    return bad("มีกลุ่มการให้บริการชื่อนี้แล้ว");

  if (await prisma.serviceGroup.findFirst({ where: { slug: parsed.data.slug, id: { not: id } } }))

    return bad("ลิงก์ (slug) นี้ถูกใช้แล้ว กรุณาตั้งใหม่");

  const updated = await prisma.serviceGroup.update({ where: { id }, data: parsed.data, include: withCount });
  await audit("service_group.update", { actor: actorOf(auth.admin), target: id, detail: { name: updated.name, fields: fieldsOf(body) } });
  revalidateTag(SERVICES_TAG, { expire: 0 }); // หน้าเว็บอัปเดตทันที
  return NextResponse.json(toServiceGroup(updated));
}

// ลบกลุ่มแล้ว บริการในกลุ่มจะกลายเป็น "ไม่มีกลุ่ม" (onDelete: SetNull ไม่ลบบริการ)
export async function DELETE(_req: Request, { params }: Ctx) {
  const auth = await adminApi("services", "delete");
  if (auth.denied) return auth.denied;
  const { id } = await params;
  const moved = await prisma.service.count({ where: { groupId: id } });
  const before = await prisma.serviceGroup.findUnique({ where: { id }, select: { name: true, slug: true } });
  const r = await prisma.serviceGroup.deleteMany({ where: { id } });
  if (r.count === 0) return bad("ไม่พบกลุ่มการให้บริการ", 404);
  await audit("service_group.delete", { actor: actorOf(auth.admin), target: id, detail: { ...before } });
  revalidateTag(SERVICES_TAG, { expire: 0 }); // หน้าเว็บอัปเดตทันที
  return NextResponse.json({ ok: true, moved });
}
