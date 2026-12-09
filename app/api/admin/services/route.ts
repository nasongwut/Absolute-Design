import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { SERVICES_TAG } from "@/lib/site/services";
import { actorOf, adminApi } from "@/lib/admin-api";
import { audit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { parseServiceInput } from "@/lib/services";
import { toService } from "@/lib/repo/catalog";

const bad = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });

export async function GET() {
  const auth = await adminApi("services", "view");
  if (auth.denied) return auth.denied;
  const list = await prisma.service.findMany({ orderBy: { createdAt: "desc" } });
  return NextResponse.json(list.map(toService));
}

export async function POST(req: Request) {
  const auth = await adminApi("services", "create");
  if (auth.denied) return auth.denied;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("ข้อมูลไม่ถูกต้อง");

  const parsed = parseServiceInput(body);
  if (!parsed.ok) return bad(parsed.message);
  const input = parsed.data;
  if (await prisma.service.findUnique({ where: { code: input.code } }))
    return bad("รหัสบริการนี้ถูกใช้แล้ว");
  if (input.groupId && !(await prisma.serviceGroup.findUnique({ where: { id: input.groupId } })))
    return bad("ไม่พบกลุ่มการให้บริการที่เลือก");

  if (await prisma.service.findFirst({ where: { slug: input.slug } }))

    return bad("ลิงก์ (slug) นี้ถูกใช้แล้ว กรุณาตั้งใหม่");

  const service = await prisma.service.create({ data: input });
  await audit("service.create", { actor: actorOf(auth.admin), target: service.id, detail: { code: service.code, slug: service.slug } });
  revalidateTag(SERVICES_TAG, { expire: 0 }); // หน้าเว็บอัปเดตทันที
  return NextResponse.json(toService(service), { status: 201 });
}
