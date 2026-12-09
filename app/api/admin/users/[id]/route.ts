import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { actorOf, adminApi } from "@/lib/admin-api";
import { audit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { diffPerms, isSubsetPerms, matchRole, samePerms, sanitizePerms, type Permissions } from "@/lib/permissions";
import { UserRuleError, countOtherActiveOwners, parsePassword, runSerializable, toAdminUser } from "@/lib/repo/users";

const bad = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });

type Ctx = { params: Promise<{ id: string }> };
const LAST_OWNER = "ต้องมีเจ้าของระบบที่ใช้งานอยู่อย่างน้อย 1 คน";

// กฎการจัดการผู้ใช้ (C-01)
// · เฉพาะเจ้าของระบบแก้ไข/ลบบัญชีเจ้าของระบบ หรือให้สิทธิ์ระดับเจ้าของระบบได้
// · ผู้ที่ไม่ใช่เจ้าของระบบ จัดการได้เฉพาะผู้ใช้ที่มีสิทธิ์ไม่เกินตัวเอง และให้สิทธิ์ได้ไม่เกินสิทธิ์ของตัวเอง
//   (ไม่เช่นนั้นเปลี่ยนรหัสผ่าน/อีเมลของผู้มีสิทธิ์สูงกว่าแล้วยึดบัญชีได้)
// · ห้ามเปลี่ยนสิทธิ์/บทบาท/สถานะ หรือลบบัญชีตัวเอง (เจ้าของระบบก็เช่นกัน ต้องให้เจ้าของระบบอีกคนทำ)
function checkManage(actor: { role: string; permissions: unknown }, target: { role: string; permissions: unknown }) {
  if (actor.role === "owner") return null;
  if (target.role === "owner") return "เฉพาะเจ้าของระบบเท่านั้นที่จัดการบัญชีเจ้าของระบบได้";
  if (!isSubsetPerms(sanitizePerms(target.permissions), sanitizePerms(actor.permissions)))
    return "จัดการผู้ใช้งานที่มีสิทธิ์มากกว่าตัวเองไม่ได้";
  return null;
}

export async function PATCH(req: Request, { params }: Ctx) {
  const g = await adminApi("users", "edit");
  if (g.denied) return g.denied;
  const actor = g.admin;
  const { id } = await params;
  const user = await prisma.adminUser.findUnique({ where: { id } });
  if (!user) return bad("ไม่พบผู้ใช้งาน", 404);
  const denied = checkManage(actor, user);
  if (denied) return bad(denied, 403);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("ข้อมูลไม่ถูกต้อง");

  const name = body.name !== undefined ? String(body.name).trim() : user.name;
  const email =
    body.email !== undefined ? String(body.email).trim().toLowerCase() : user.email;
  if (!name) return bad("กรุณากรอกชื่อ-นามสกุล");
  if (!/^\S+@\S+\.\S+$/.test(email)) return bad("รูปแบบอีเมลไม่ถูกต้อง");

  const beforePerms = sanitizePerms(user.permissions);
  const permissions: Permissions =
    body.permissions !== undefined ? sanitizePerms(body.permissions) : beforePerms;
  const role = matchRole(permissions);
  const status: "active" | "suspended" =
    body.status === "suspended" || body.status === "active" ? body.status : user.status;
  const permsChanged = !samePerms(beforePerms, permissions);
  const statusChanged = status !== user.status;

  const self = user.id === actor.id;
  if (self && (permsChanged || statusChanged || role !== user.role))
    return bad("เปลี่ยนสิทธิ์ บทบาท หรือสถานะของบัญชีตัวเองไม่ได้ ให้ผู้ดูแลคนอื่นเปลี่ยนให้", 403);
  if (actor.role !== "owner") {
    if (role === "owner") return bad("เฉพาะเจ้าของระบบเท่านั้นที่ให้สิทธิ์ระดับเจ้าของระบบได้", 403);
    if (!isSubsetPerms(permissions, sanitizePerms(actor.permissions)))
      return bad("ให้สิทธิ์เกินกว่าสิทธิ์ของตัวเองไม่ได้", 403);
  }

  if (await prisma.adminUser.findFirst({ where: { email, id: { not: id } } }))
    return bad("อีเมลนี้ถูกใช้งานแล้ว");
  const pw = await parsePassword(body.password);
  if (pw.error) return bad(pw.error);

  // เปลี่ยนรหัสผ่านตัวเอง = ออกจากระบบเครื่องอื่นทั้งหมด แต่คงเครื่องนี้ไว้
  const currentSessionId = self && pw.hash ? (await getAdminSession())?.sessionId : undefined;

  let updated;
  try {
    updated = await runSerializable(async (tx) => {
      // อ่านค่าล่าสุดใน transaction แล้วตรวจ "เจ้าของคนสุดท้าย" ก่อนเขียน
      const cur = await tx.adminUser.findUnique({ where: { id } });
      if (!cur) throw new UserRuleError("ไม่พบผู้ใช้งาน", 404);
      const wasActiveOwner = cur.role === "owner" && cur.status === "active";
      const stillActiveOwner = role === "owner" && status === "active";
      if (wasActiveOwner && !stillActiveOwner && (await countOtherActiveOwners(tx, id)) < 1)
        throw new UserRuleError(LAST_OWNER);

      const u = await tx.adminUser.update({
        where: { id },
        data: { name, email, permissions, role, status, ...(pw.hash ? { passwordHash: pw.hash } : {}) },
      });
      // ระงับบัญชีหรือเปลี่ยนรหัสผ่าน = ออกจากระบบทุกเครื่อง (ยกเว้นเครื่องที่ผู้ใช้เปลี่ยนรหัสผ่านตัวเอง)
      if (status === "suspended" || pw.hash)
        await tx.adminSession.deleteMany({
          where: { userId: id, ...(currentSessionId && status !== "suspended" ? { id: { not: currentSessionId } } : {}) },
        });
      return u;
    });
  } catch (e) {
    if (e instanceof UserRuleError) return bad(e.message, e.status);
    if ((e as { code?: string }).code === "P2002") return bad("อีเมลนี้ถูกใช้งานแล้ว");
    throw e;
  }

  const changed = [
    name !== user.name && "name",
    email !== user.email && "email",
    permsChanged && "permissions",
    role !== user.role && "role",
    statusChanged && "status",
    pw.hash && "password",
  ].filter(Boolean);
  await audit("user.update", {
    actor: actorOf(actor),
    target: id,
    detail: {
      email: updated.email,
      changed,
      ...(email !== user.email ? { emailBefore: user.email } : {}),
      ...(role !== user.role ? { roleBefore: user.role, roleAfter: role } : {}),
      ...(statusChanged ? { statusBefore: user.status, statusAfter: status } : {}),
      ...(permsChanged ? { permissionsBefore: beforePerms, permissionsAfter: permissions, permissionsDiff: diffPerms(beforePerms, permissions) } : {}),
    },
  });
  if (pw.hash)
    await audit("user.password_change", {
      actor: actorOf(actor),
      target: id,
      detail: { email: updated.email, self, sessionsRevoked: self ? "others" : "all" },
    });
  return NextResponse.json(toAdminUser(updated));
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const g = await adminApi("users", "delete");
  if (g.denied) return g.denied;
  const actor = g.admin;
  const { id } = await params;
  if (id === actor.id) return bad("ลบบัญชีตัวเองไม่ได้ ให้ผู้ดูแลคนอื่นลบให้", 403);
  const u = await prisma.adminUser.findUnique({ where: { id } });
  if (!u) return bad("ไม่พบผู้ใช้งาน", 404);
  const denied = checkManage(actor, u);
  if (denied) return bad(denied, 403);

  try {
    await runSerializable(async (tx) => {
      const cur = await tx.adminUser.findUnique({ where: { id } });
      if (!cur) throw new UserRuleError("ไม่พบผู้ใช้งาน", 404);
      if (cur.role === "owner" && cur.status === "active" && (await countOtherActiveOwners(tx, id)) < 1)
        throw new UserRuleError(LAST_OWNER);
      await tx.adminUser.delete({ where: { id } }); // session ถูกลบตาม (onDelete: Cascade)
    });
  } catch (e) {
    if (e instanceof UserRuleError) return bad(e.message, e.status);
    throw e;
  }

  await audit("user.delete", {
    actor: actorOf(actor),
    target: id,
    detail: { email: u.email, name: u.name, role: u.role, status: u.status, permissions: sanitizePerms(u.permissions) },
  });
  return NextResponse.json({ ok: true });
}
