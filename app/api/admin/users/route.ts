import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { matchRole, sanitizePerms } from "@/lib/permissions";
import { parsePassword, toAdminUser } from "@/lib/repo/users";

const bad = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });

export async function GET() {
  if (!(await isAdmin())) return bad("Unauthorized", 401);
  const users = await prisma.adminUser.findMany({ orderBy: { createdAt: "asc" } });
  return NextResponse.json(users.map(toAdminUser));
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return bad("Unauthorized", 401);
  const body = await req.json().catch(() => null);
  if (!body) return bad("ข้อมูลไม่ถูกต้อง");

  const name = String(body.name ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  if (!name) return bad("กรุณากรอกชื่อ-นามสกุล");
  if (!/^\S+@\S+\.\S+$/.test(email)) return bad("รูปแบบอีเมลไม่ถูกต้อง");
  if (await prisma.adminUser.findUnique({ where: { email } })) return bad("อีเมลนี้ถูกใช้งานแล้ว");
  const pw = await parsePassword(body.password);
  if (pw.error) return bad(pw.error);

  const permissions = sanitizePerms(body.permissions);
  const user = await prisma.adminUser.create({
    data: {
      name,
      email,
      passwordHash: pw.hash ?? null,
      role: matchRole(permissions),
      status: body.status === "suspended" ? "suspended" : "active",
      permissions,
    },
  });
  return NextResponse.json(toAdminUser(user), { status: 201 });
}
