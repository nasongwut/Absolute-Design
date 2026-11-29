import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE, createSession } from "@/lib/admin-auth";

// แฮชหลอกไว้เทียบเมื่อไม่พบอีเมล ให้เวลาตอบสนองใกล้เคียงกัน (เดาไม่ได้ว่าอีเมลไหนมีในระบบ)
const DUMMY_HASH = "$2b$12$FvOLVupkNXA10AVZZWTzAugCpft4BzIzgpmz/FbY1f6YDy0q5MmBm";
const FAIL = "อีเมลหรือรหัสผ่านไม่ถูกต้อง";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = String(body?.email ?? "").trim().toLowerCase();
  const password = String(body?.password ?? "");
  if (!email || !password) return NextResponse.json({ message: FAIL }, { status: 401 });

  const user = await prisma.adminUser.findUnique({ where: { email } });
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !user.passwordHash || !ok)
    return NextResponse.json({ message: FAIL }, { status: 401 });
  if (user.status !== "active")
    return NextResponse.json({ message: "บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ" }, { status: 403 });

  const { token, expiresAt } = await createSession(user.id, {
    userAgent: req.headers.get("user-agent"),
    ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
  });
  await prisma.adminUser.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  // ล้าง session ที่หมดอายุแล้วของผู้ใช้คนนี้
  await prisma.adminSession.deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } });

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  return res;
}
