import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { SERVICES_TAG } from "@/lib/site/services";
import { actorOf, adminApi } from "@/lib/admin-api";
import { audit, fieldsOf } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { parseServiceInput } from "@/lib/services";
import { toService } from "@/lib/repo/catalog";

const bad = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const auth = await adminApi("services", "edit");
  if (auth.denied) return auth.denied;
  const { id } = await params;
  const service = await prisma.service.findUnique({ where: { id } });
  if (!service) return bad("ไม่พบบริการ", 404);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("ข้อมูลไม่ถูกต้อง");

  // ส่งมาเฉพาะบางฟิลด์ได้ (เช่น { isActive: false }) ที่เหลือใช้ค่าเดิม
  const parsed = parseServiceInput({ ...toService(service), ...body });
  if (!parsed.ok) return bad(parsed.message);
  const input = parsed.data;
  if (await prisma.service.findFirst({ where: { code: input.code, id: { not: id } } }))
    return bad("รหัสบริการนี้ถูกใช้แล้ว");
  if (input.groupId && !(await prisma.serviceGroup.findUnique({ where: { id: input.groupId } })))
    return bad("ไม่พบกลุ่มการให้บริการที่เลือก");

  if (await prisma.service.findFirst({ where: { slug: input.slug, id: { not: id } } }))

    return bad("ลิงก์ (slug) นี้ถูกใช้แล้ว กรุณาตั้งใหม่");

  const updated = await prisma.service.update({ where: { id }, data: input });
  await audit("service.update", { actor: actorOf(auth.admin), target: id, detail: { code: updated.code, fields: fieldsOf(body) } });
  revalidateTag(SERVICES_TAG, { expire: 0 }); // หน้าเว็บอัปเดตทันที
  return NextResponse.json(toService(updated));
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const auth = await adminApi("services", "delete");
  if (auth.denied) return auth.denied;
  const { id } = await params;
  const before = await prisma.service.findUnique({ where: { id }, select: { code: true, name: true } });
  const r = await prisma.service.deleteMany({ where: { id } });
  if (r.count === 0) return bad("ไม่พบบริการ", 404);
  await audit("service.delete", { actor: actorOf(auth.admin), target: id, detail: { ...before } });
  revalidateTag(SERVICES_TAG, { expire: 0 }); // หน้าเว็บอัปเดตทันที
  return NextResponse.json({ ok: true });
}
