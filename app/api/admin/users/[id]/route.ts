import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { countActiveOwners, users } from "@/lib/users-store";
import { matchRole, sanitizePerms } from "@/lib/permissions";

const bad = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });

type Ctx = { params: Promise<{ id: string }> };
const LAST_OWNER = "ต้องมีเจ้าของระบบที่ใช้งานอยู่อย่างน้อย 1 คน";

export async function PATCH(req: Request, { params }: Ctx) {
  if (!(await isAdmin())) return bad("Unauthorized", 401);
  const { id } = await params;
  const user = users.find((u) => u.id === id);
  if (!user) return bad("ไม่พบผู้ใช้งาน", 404);

  const body = await req.json().catch(() => null);
  if (!body) return bad("ข้อมูลไม่ถูกต้อง");

  const name = body.name !== undefined ? String(body.name).trim() : user.name;
  const email =
    body.email !== undefined ? String(body.email).trim().toLowerCase() : user.email;
  if (!name) return bad("กรุณากรอกชื่อ-นามสกุล");
  if (!/^\S+@\S+\.\S+$/.test(email)) return bad("รูปแบบอีเมลไม่ถูกต้อง");
  if (users.some((u) => u.id !== id && u.email === email))
    return bad("อีเมลนี้ถูกใช้งานแล้ว");

  const permissions =
    body.permissions !== undefined ? sanitizePerms(body.permissions) : user.permissions;
  const role = matchRole(permissions);
  const status =
    body.status === "suspended" || body.status === "active" ? body.status : user.status;

  const wasActiveOwner = user.role === "owner" && user.status === "active";
  const stillActiveOwner = role === "owner" && status === "active";
  if (wasActiveOwner && !stillActiveOwner && countActiveOwners() <= 1)
    return bad(LAST_OWNER);

  Object.assign(user, { name, email, permissions, role, status });
  return NextResponse.json(user);
}

export async function DELETE(_req: Request, { params }: Ctx) {
  if (!(await isAdmin())) return bad("Unauthorized", 401);
  const { id } = await params;
  const i = users.findIndex((u) => u.id === id);
  if (i < 0) return bad("ไม่พบผู้ใช้งาน", 404);

  const u = users[i];
  if (u.role === "owner" && u.status === "active" && countActiveOwners() <= 1)
    return bad(LAST_OWNER);

  users.splice(i, 1);
  return NextResponse.json({ ok: true });
}
