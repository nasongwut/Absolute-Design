import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getAdminSession, hasPerm } from "@/lib/admin-auth";
import { actorOf, adminApi } from "@/lib/admin-api";
import { audit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { ROLES, clonePerms, diffPerms, isSubsetPerms, matchRole, samePerms, sanitizePerms, type Permissions, type RoleKey } from "@/lib/permissions";
import { UserRuleError, countOtherActiveOwners, parsePassword, runSerializable, toAdminUser } from "@/lib/repo/users";

const bad = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });

type Ctx = { params: Promise<{ id: string }> };
const LAST_OWNER = "ต้องมีเจ้าของระบบที่ใช้งานอยู่อย่างน้อย 1 คน";
const REAUTH_FAIL = "รหัสผ่านปัจจุบันไม่ถูกต้อง";
const REAUTH_WINDOW_MS = 15 * 60_000;
const REAUTH_MAX = 5;
// แฮชหลอก (บัญชีไม่มีรหัสผ่าน) ให้เวลาตอบสนองเท่ากัน
const DUMMY_HASH = "$2b$12$FvOLVupkNXA10AVZZWTzAugCpft4BzIzgpmz/FbY1f6YDy0q5MmBm";

/** สิทธิ์ของผู้ใช้ตามที่ควรเป็น: เจ้าของระบบ = ชุดเต็มเสมอ (ค่าที่เก็บไว้อาจเก่ากว่าเมนูใหม่) */
const effectivePerms = (u: { role: string; permissions: unknown }): Permissions =>
  u.role === "owner" ? clonePerms(ROLES.owner.permissions) : sanitizePerms(u.permissions);

// กฎการจัดการผู้ใช้ (C-01)
// · เฉพาะเจ้าของระบบแก้ไข/ลบบัญชีเจ้าของระบบ หรือให้สิทธิ์ระดับเจ้าของระบบได้
// · ผู้ที่ไม่ใช่เจ้าของระบบ จัดการได้เฉพาะผู้ใช้ที่มีสิทธิ์ไม่เกินตัวเอง และให้สิทธิ์ได้ไม่เกินสิทธิ์ของตัวเอง
//   (ไม่เช่นนั้นเปลี่ยนรหัสผ่าน/อีเมลของผู้มีสิทธิ์สูงกว่าแล้วยึดบัญชีได้)
// · ห้ามเปลี่ยนสิทธิ์/บทบาท/สถานะ หรือลบบัญชีตัวเอง (เจ้าของระบบก็เช่นกัน ต้องให้เจ้าของระบบอีกคนทำ)
function checkManage(actor: { role: string; permissions: unknown }, target: { role: string; permissions: unknown }) {
  if (actor.role === "owner") return null;
  if (target.role === "owner") return "เฉพาะเจ้าของระบบเท่านั้นที่จัดการบัญชีเจ้าของระบบได้";
  if (!isSubsetPerms(effectivePerms(target), sanitizePerms(actor.permissions)))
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

  // เจ้าของระบบ (A-N4): คงบทบาท "owner" ไว้ ถ้าไม่ได้ส่งสิทธิ์มา หรือส่งมาเท่ากับสิทธิ์ที่เก็บไว้เดิม
  // หรือเท่ากับชุดเต็มของเจ้าของระบบ → เก็บเป็นชุดเต็มของเจ้าของระบบ (ปรับให้เป็นมาตรฐาน)
  // การแก้ชื่อ/อีเมล/รหัสผ่านของตัวเองจึงไม่ถูกนับเป็นการเปลี่ยนบทบาท
  const storedPerms = sanitizePerms(user.permissions);
  const beforePerms = effectivePerms(user);
  const submitted: Permissions | null = body.permissions !== undefined ? sanitizePerms(body.permissions) : null;
  const keepOwner =
    user.role === "owner" &&
    (submitted === null || samePerms(submitted, storedPerms) || samePerms(submitted, ROLES.owner.permissions));
  const permissions: Permissions = keepOwner ? clonePerms(ROLES.owner.permissions) : (submitted ?? beforePerms);
  const role: RoleKey = keepOwner ? "owner" : matchRole(permissions);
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

  // เปลี่ยนรหัสผ่าน/อีเมลของตัวเอง ต้องยืนยันรหัสผ่านปัจจุบัน (A-N3) — กัน session ที่ถูกขโมยยึดบัญชีถาวร
  const pwRequested = typeof body.password === "string" && body.password !== "";
  if (self && (pwRequested || email !== user.email)) {
    const since = new Date(Date.now() - REAUTH_WINDOW_MS);
    const fails = await prisma.adminAuditLog.count({ where: { action: "user.reauth_fail", target: id, createdAt: { gte: since } } });
    if (fails >= REAUTH_MAX)
      return bad("ยืนยันรหัสผ่านไม่สำเร็จหลายครั้งเกินไป กรุณารอ 15 นาทีแล้วลองใหม่", 429);
    const current = typeof body.currentPassword === "string" ? body.currentPassword : "";
    const ok = await bcrypt.compare(current.slice(0, 200), user.passwordHash ?? DUMMY_HASH);
    if (!current || !user.passwordHash || !ok) {
      await audit("user.reauth_fail", {
        actor: actorOf(actor),
        target: id,
        detail: { reason: !current ? "missing" : "bad_password", changing: [pwRequested && "password", email !== user.email && "email"].filter(Boolean) },
      });
      return bad(REAUTH_FAIL, 403);
    }
  }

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
      // ตรวจสิทธิ์จัดการซ้ำกับค่าล่าสุด (A-N7): ผู้ใช้เป้าหมาย/ผู้ทำ อาจถูกเปลี่ยนสิทธิ์ระหว่างนี้
      const freshActor = await tx.adminUser.findUnique({ where: { id: actor.id } });
      if (!freshActor || freshActor.status !== "active" || !hasPerm(freshActor, "users", "edit"))
        throw new UserRuleError("ไม่มีสิทธิ์แก้ไขผู้ใช้งาน", 403);
      const deniedNow = checkManage(freshActor, cur);
      if (deniedNow) throw new UserRuleError(deniedNow, 403);
      if (freshActor.role !== "owner" && (role === "owner" || !isSubsetPerms(permissions, sanitizePerms(freshActor.permissions))))
        throw new UserRuleError("ให้สิทธิ์เกินกว่าสิทธิ์ของตัวเองไม่ได้", 403);
      if (cur.role !== user.role) throw new UserRuleError("ข้อมูลผู้ใช้งานถูกเปลี่ยนระหว่างนี้ กรุณาโหลดหน้าใหม่แล้วลองอีกครั้ง", 409);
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
  return NextResponse.json({ ...toAdminUser(updated), isSelf: self });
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
      const freshActor = await tx.adminUser.findUnique({ where: { id: actor.id } });
      if (!freshActor || freshActor.status !== "active" || !hasPerm(freshActor, "users", "delete"))
        throw new UserRuleError("ไม่มีสิทธิ์ลบผู้ใช้งาน", 403);
      const deniedNow = checkManage(freshActor, cur);
      if (deniedNow) throw new UserRuleError(deniedNow, 403);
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
