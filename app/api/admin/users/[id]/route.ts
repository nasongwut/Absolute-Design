import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { matchRole, sanitizePerms } from "@/lib/permissions";
import { parsePassword, toAdminUser } from "@/lib/repo/users";

const bad = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });

type Ctx = { params: Promise<{ id: string }> };
const LAST_OWNER = "ต้องมีเจ้าของระบบที่ใช้งานอยู่อย่างน้อย 1 คน";
const countActiveOwners = () =>
  prisma.adminUser.count({ where: { role: "owner", status: "active" } });

export async function PATCH(req: Request, { params }: Ctx) {
  if (!(await isAdmin())) return bad("Unauthorized", 401);
  const { id } = await params;
  const user = await prisma.adminUser.findUnique({ where: { id } });
  if (!user) return bad("ไม่พบผู้ใช้งาน", 404);

  const body = await req.json().catch(() => null);
  if (!body) return bad("ข้อมูลไม่ถูกต้อง");

  const name = body.name !== undefined ? String(body.name).trim() : user.name;
  const email =
    body.email !== undefined ? String(body.email).trim().toLowerCase() : user.email;
  if (!name) return bad("กรุณากรอกชื่อ-นามสกุล");
  if (!/^\S+@\S+\.\S+$/.test(email)) return bad("รูปแบบอีเมลไม่ถูกต้อง");
  if (await prisma.adminUser.findFirst({ where: { email, id: { not: id } } }))
    return bad("อีเมลนี้ถูกใช้งานแล้ว");
  const pw = await parsePassword(body.password);
  if (pw.error) return bad(pw.error);

  const permissions =
    body.permissions !== undefined ? sanitizePerms(body.permissions) : sanitizePerms(user.permissions);
  const role = matchRole(permissions);
  const status =
    body.status === "suspended" || body.status === "active" ? body.status : user.status;

  const wasActiveOwner = user.role === "owner" && user.status === "active";
  const stillActiveOwner = role === "owner" && status === "active";
  if (wasActiveOwner && !stillActiveOwner && (await countActiveOwners()) <= 1)
    return bad(LAST_OWNER);

  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.adminUser.update({
      where: { id },
      data: { name, email, permissions, role, status, ...(pw.hash ? { passwordHash: pw.hash } : {}) },
    });
    // ระงับบัญชีหรือเปลี่ยนรหัสผ่าน = ออกจากระบบทุกเครื่อง
    if (status === "suspended" || pw.hash) await tx.adminSession.deleteMany({ where: { userId: id } });
    return u;
  });
  return NextResponse.json(toAdminUser(updated));
}

export async function DELETE(_req: Request, { params }: Ctx) {
  if (!(await isAdmin())) return bad("Unauthorized", 401);
  const { id } = await params;
  const u = await prisma.adminUser.findUnique({ where: { id } });
  if (!u) return bad("ไม่พบผู้ใช้งาน", 404);
  if (u.role === "owner" && u.status === "active" && (await countActiveOwners()) <= 1)
    return bad(LAST_OWNER);

  await prisma.adminUser.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
