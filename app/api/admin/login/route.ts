import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE, createSession, sessionCookieOptions } from "@/lib/admin-auth";
import { audit } from "@/lib/audit";
import { clientIpFrom } from "@/lib/request-ip";

// แฮชหลอกไว้เทียบเมื่อไม่พบอีเมล ให้เวลาตอบสนองใกล้เคียงกัน (เดาไม่ได้ว่าอีเมลไหนมีในระบบ)
const DUMMY_HASH = "$2b$12$FvOLVupkNXA10AVZZWTzAugCpft4BzIzgpmz/FbY1f6YDy0q5MmBm";
const FAIL = "อีเมลหรือรหัสผ่านไม่ถูกต้อง";

// กันเดารหัสผ่าน (M-01): นับการล็อกอินไม่สำเร็จจากตาราง admin_audit_logs (ใช้ได้แม้รันหลาย process)
// · ต่ออีเมล: 5 ครั้ง / 15 นาที (นับเฉพาะหลังล็อกอินสำเร็จครั้งล่าสุด) · ต่อ IP: 20 ครั้ง / 15 นาที
// นับเหมือนกันทั้งอีเมลที่มีและไม่มีในระบบ → ผลตอบกลับไม่บอกว่าอีเมลมีอยู่หรือไม่
const WINDOW_MS = 15 * 60_000;
const MAX_PER_EMAIL = 5;
const MAX_PER_IP = 20;
const LOCKED = "พยายามเข้าสู่ระบบไม่สำเร็จหลายครั้งเกินไป กรุณารอ 15 นาทีแล้วลองใหม่";

async function isThrottled(email: string, ip: string) {
  const since = new Date(Date.now() - WINDOW_MS);
  const lastOk = await prisma.adminAuditLog.findFirst({
    where: { action: "login.success", target: email, createdAt: { gte: since } },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  const [byEmail, byIp] = await Promise.all([
    prisma.adminAuditLog.count({
      where: { action: "login.fail", target: email, createdAt: { gt: lastOk?.createdAt ?? since } },
    }),
    ip ? prisma.adminAuditLog.count({ where: { action: "login.fail", ip, createdAt: { gte: since } } }) : 0,
  ]);
  if (byEmail >= MAX_PER_EMAIL) return "email";
  if (byIp >= MAX_PER_IP) return "ip";
  return null;
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = String(body?.email ?? "").trim().toLowerCase().slice(0, 200);
  const password = String(body?.password ?? "");
  if (!email || !password) return NextResponse.json({ message: FAIL }, { status: 401 });
  const ip = clientIpFrom(req.headers);

  const throttled = await isThrottled(email, ip);
  if (throttled) {
    // บันทึกการถูกล็อกครั้งเดียวต่อช่วงเวลา (กันตาราง log โตจากการยิงซ้ำ)
    const logged = await prisma.adminAuditLog.count({
      where: { action: "login.locked", target: email, ip, createdAt: { gte: new Date(Date.now() - WINDOW_MS) } },
    });
    if (!logged) await audit("login.locked", { target: email, detail: { by: throttled } });
    return NextResponse.json(
      { message: LOCKED },
      { status: 429, headers: { "Retry-After": String(WINDOW_MS / 1000) } }
    );
  }

  const user = await prisma.adminUser.findUnique({ where: { email } });
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !user.passwordHash || !ok) {
    await audit("login.fail", {
      target: email,
      detail: { reason: !user ? "unknown_email" : !user.passwordHash ? "no_password" : "bad_password" },
    });
    return NextResponse.json({ message: FAIL }, { status: 401 });
  }
  if (user.status !== "active") {
    await audit("login.fail", { target: email, detail: { reason: "suspended" } });
    return NextResponse.json({ message: "บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ" }, { status: 403 });
  }

  const { token, expiresAt } = await createSession(user.id, {
    userAgent: req.headers.get("user-agent"),
    ip: ip || null,
  });
  await prisma.adminUser.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  // ล้าง session ที่หมดอายุแล้วของผู้ใช้คนนี้
  await prisma.adminSession.deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } });
  await audit("login.success", { actor: { id: user.id, email: user.email }, target: email });

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(req, expiresAt));
  return res;
}
