import { NextResponse } from "next/server";
import { actorOf, adminApi } from "@/lib/admin-api";
import { audit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { ROLES, isSubsetPerms, matchRole, sanitizePerms } from "@/lib/permissions";
import { parsePassword, toAdminUser } from "@/lib/repo/users";

const bad = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });

export async function GET() {
  const g = await adminApi("users", "view");
  if (g.denied) return g.denied;
  const users = await prisma.adminUser.findMany({ orderBy: { createdAt: "asc" } });
  return NextResponse.json(users.map((u) => ({ ...toAdminUser(u), isSelf: u.id === g.admin.id })));
}

export async function POST(req: Request) {
  const g = await adminApi("users", "create");
  if (g.denied) return g.denied;
  const actor = g.admin;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("ข้อมูลไม่ถูกต้อง");

  const name = String(body.name ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  if (!name) return bad("กรุณากรอกชื่อ-นามสกุล");
  if (!/^\S+@\S+\.\S+$/.test(email)) return bad("รูปแบบอีเมลไม่ถูกต้อง");

  // บทบาทคำนวณจากชุดสิทธิ์ (ไม่เชื่อ role ที่ส่งมา)
  const permissions = sanitizePerms(body.permissions);
  const role = matchRole(permissions);
  const actorIsOwner = actor.role === "owner";
  if (role === "owner" && !actorIsOwner) return bad("เฉพาะเจ้าของระบบเท่านั้นที่สร้างผู้ใช้งานระดับเจ้าของระบบได้", 403);
  if (!actorIsOwner && !isSubsetPerms(permissions, sanitizePerms(actor.permissions)))
    return bad("ให้สิทธิ์เกินกว่าสิทธิ์ของตัวเองไม่ได้", 403);

  if (await prisma.adminUser.findUnique({ where: { email } })) return bad("อีเมลนี้ถูกใช้งานแล้ว");
  const pw = await parsePassword(body.password);
  if (pw.error) return bad(pw.error);

  const status = body.status === "suspended" ? "suspended" : "active";
  const user = await prisma.adminUser
    .create({
      data: { name, email, passwordHash: pw.hash ?? null, role, status, permissions },
    })
    .catch((e: { code?: string }) => {
      if (e.code === "P2002") return null; // อีเมลซ้ำ (สร้างพร้อมกัน)
      throw e;
    });
  if (!user) return bad("อีเมลนี้ถูกใช้งานแล้ว");

  await audit("user.create", {
    actor: actorOf(actor),
    target: user.id,
    detail: { email, name, role, roleLabel: ROLES[role].label, status, permissions, passwordSet: Boolean(pw.hash) },
  });
  return NextResponse.json(toAdminUser(user), { status: 201 });
}
