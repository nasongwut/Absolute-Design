import { ROLES, sanitizePerms, type Action, type ModuleKey } from "@/lib/permissions";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import type { AdminUser as DbAdminUser } from "@/generated/prisma/client";

// ชื่อ cookie คงเดิม (ไม่ใช้ __Host- prefix): lib/control/pdf.ts ตั้ง cookie นี้ให้ Chrome ฝั่งเซิร์ฟเวอร์
// ผ่าน http://localhost (หรือ PDF_BASE_URL) ซึ่ง __Host- ต้องมี Secure — เปลี่ยนชื่อแล้วการสร้าง PDF จะเสีย
// และผู้ใช้ทุกคนจะถูกออกจากระบบ · ความปลอดภัยของ cookie ได้จาก httpOnly + Secure (ดู sessionCookieOptions)
export const SESSION_COOKIE = "admin_session";
export const SESSION_HOURS = 8; // อายุสูงสุดของ session
export const SESSION_IDLE_MINUTES = 60; // ไม่ได้ใช้งานเกินนี้ = ต้องเข้าสู่ระบบใหม่
const TOUCH_EVERY_MS = 5 * 60_000; // อัปเดต lastSeenAt อย่างมากทุก 5 นาที (ลดการเขียนฐานข้อมูล)

// เก็บเฉพาะแฮชของ token ในฐานข้อมูล (ถ้าฐานข้อมูลรั่ว ก็เอา token ไปใช้ต่อไม่ได้)
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createSession(userId: string, meta: { userAgent?: string | null; ip?: string | null }) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 3600_000);
  await prisma.adminSession.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      userAgent: meta.userAgent?.slice(0, 300) ?? null,
      ip: meta.ip?.slice(0, 64) ?? null,
      expiresAt,
      lastSeenAt: new Date(),
    },
  });
  return { token, expiresAt };
}

/** request นี้มาทาง https หรือไม่ (ตรงหรือผ่าน reverse proxy ที่ตั้ง X-Forwarded-Proto) */
function isHttps(req: Request) {
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (proto === "https") return true;
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}

/** ค่า cookie ของ session: Secure เสมอเมื่อเป็น production หรือเปิดผ่าน https (ไม่พึ่ง NODE_ENV อย่างเดียว) */
export function sessionCookieOptions(req: Request, expires?: Date) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" || isHttps(req),
    sameSite: "lax" as const,
    path: "/",
    ...(expires ? { expires } : { maxAge: 0 }),
  };
}

/** session ปัจจุบัน + ผู้ใช้ (null = ไม่ได้ล็อกอิน, หมดอายุ, ไม่ได้ใช้งานนานเกิน, หรือบัญชีถูกระงับ) */
export async function getAdminSession(): Promise<{ sessionId: string; user: DbAdminUser } | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.adminSession.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!session) return null;
  const now = Date.now();
  const idle = now - session.lastSeenAt.getTime() > SESSION_IDLE_MINUTES * 60_000;
  if (session.expiresAt.getTime() <= now || idle) {
    // หมดอายุ / ไม่ได้ใช้งานนาน → ลบทิ้ง ใช้ token นี้ต่อไม่ได้อีก
    await prisma.adminSession.deleteMany({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  if (session.user.status !== "active") return null;
  if (now - session.lastSeenAt.getTime() > TOUCH_EVERY_MS) {
    await prisma.adminSession
      .updateMany({ where: { id: session.id }, data: { lastSeenAt: new Date(now) } })
      .catch(() => {});
  }
  return { sessionId: session.id, user: session.user };
}

// ผู้ดูแลที่ล็อกอินอยู่ (null = ไม่ได้ล็อกอิน, session หมดอายุ/ไม่ได้ใช้งานนาน หรือบัญชีถูกระงับ)
// ใช้เพื่อ "ระบุตัวตน" เท่านั้น — การอนุญาตให้ทำอะไรต้องใช้ getAdminWith(module, action)
// เจ้าของระบบ: คืนสิทธิ์เป็นชุดเต็มของเจ้าของระบบเสมอ (สิทธิ์ที่เก็บไว้อาจเก่ากว่าเมนูใหม่ เช่น "control")
export async function getAdmin() {
  const user = (await getAdminSession())?.user ?? null;
  return user ? normalizeOwner(user) : null;
}

/** role "owner" → permissions = ROLES.owner.permissions (ชุดเต็ม) ใช้ตอนแสดงผล/ตรวจสิทธิ์ */
export function normalizeOwner<T extends Pick<DbAdminUser, "role" | "permissions">>(user: T): T {
  if (user.role !== "owner") return user;
  return { ...user, permissions: ROLES.owner.permissions as DbAdminUser["permissions"] };
}

/** ผู้ใช้นี้มีสิทธิ์ action ในเมนู module หรือไม่ (เจ้าของระบบมีทุกสิทธิ์) */
export function hasPerm(user: Pick<DbAdminUser, "role" | "permissions">, module: ModuleKey, action: Action) {
  if (user.role === "owner") return true;
  return sanitizePerms(user.permissions)[module]?.includes(action) ?? false;
}

// ผู้ดูแลที่ล็อกอินและมีสิทธิ์ action ในเมนู module (null = ไม่มีสิทธิ์)
export async function getAdminWith(module: ModuleKey, action: Action) {
  const user = await getAdmin();
  if (!user) return null;
  return hasPerm(user, module, action) ? user : null;
}
