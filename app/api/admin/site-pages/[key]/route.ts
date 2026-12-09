import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { actorOf, adminApi } from "@/lib/admin-api";
import { audit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { defaults, sanitize } from "@/lib/cms/fields";
import { SITE_PAGES, isPageKey } from "@/lib/cms/pages";
import { getStoredPage, pageTag } from "@/lib/cms/store";

type Ctx = { params: Promise<{ key: string }> };
const bad = (message: string, status = 400) => NextResponse.json({ message }, { status });

// GET: ค่าปัจจุบันของหน้า (ยังไม่แปลภาษา) + ค่าเริ่มต้นจากต้นแบบ
export async function GET(_req: Request, { params }: Ctx) {
  const auth = await adminApi("website", "view");
  if (auth.denied) return auth.denied;
  const { key } = await params;
  if (!isPageKey(key)) return bad("ไม่พบหน้านี้", 404);
  const row = await prisma.sitePage.findUnique({ where: { key }, select: { updatedAt: true } });
  return NextResponse.json({
    data: await getStoredPage(key),
    defaults: defaults(SITE_PAGES[key].fields),
    updatedAt: row?.updatedAt.toISOString() ?? null,
  });
}

// PUT: บันทึกทั้งหน้า (ค่าที่ไม่ตรงรูปแบบจะถูกแทนด้วยค่าเริ่มต้น)
export async function PUT(req: Request, { params }: Ctx) {
  const auth = await adminApi("website", "edit");
  if (auth.denied) return auth.denied;
  const { key } = await params;
  if (!isPageKey(key)) return bad("ไม่พบหน้านี้", 404);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("ข้อมูลไม่ถูกต้อง");

  const data = sanitize(SITE_PAGES[key].fields, body.data);
  const row = await prisma.sitePage.upsert({
    where: { key },
    update: { data },
    create: { key, data },
  });
  await audit("site_page.update", { actor: actorOf(auth.admin), target: key });
  revalidateTag(pageTag(key), { expire: 0 }); // หน้าเว็บแสดงข้อความใหม่ทันที
  return NextResponse.json({ data, updatedAt: row.updatedAt.toISOString() });
}

// DELETE: กลับไปใช้ข้อความเริ่มต้นจากต้นแบบทั้งหน้า
export async function DELETE(_req: Request, { params }: Ctx) {
  const auth = await adminApi("website", "delete");
  if (auth.denied) return auth.denied;
  const { key } = await params;
  if (!isPageKey(key)) return bad("ไม่พบหน้านี้", 404);
  const r = await prisma.sitePage.deleteMany({ where: { key } });
  await audit("site_page.reset", { actor: actorOf(auth.admin), target: key, detail: { deleted: r.count } });
  revalidateTag(pageTag(key), { expire: 0 });
  return NextResponse.json({ data: defaults(SITE_PAGES[key].fields), updatedAt: null });
}
