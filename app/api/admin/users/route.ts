import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { users } from "@/lib/users-store";
import { matchRole, sanitizePerms, type AdminUser } from "@/lib/permissions";

const bad = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });

export async function GET() {
  if (!(await isAdmin())) return bad("Unauthorized", 401);
  return NextResponse.json(users);
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return bad("Unauthorized", 401);
  const body = await req.json().catch(() => null);
  if (!body) return bad("ข้อมูลไม่ถูกต้อง");

  const name = String(body.name ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  if (!name) return bad("กรุณากรอกชื่อ-นามสกุล");
  if (!/^\S+@\S+\.\S+$/.test(email)) return bad("รูปแบบอีเมลไม่ถูกต้อง");
  if (users.some((u) => u.email === email)) return bad("อีเมลนี้ถูกใช้งานแล้ว");

  const permissions = sanitizePerms(body.permissions);
  const user: AdminUser = {
    id: crypto.randomUUID(),
    name,
    email,
    role: matchRole(permissions),
    status: body.status === "suspended" ? "suspended" : "active",
    permissions,
    lastLogin: null,
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  return NextResponse.json(user, { status: 201 });
}
