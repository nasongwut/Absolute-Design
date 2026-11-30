import { sanitizePerms, type Action, type ModuleKey } from "@/lib/permissions";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

export const SESSION_COOKIE = "admin_session";
export const SESSION_HOURS = 8;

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
    },
  });
  return { token, expiresAt };
}

// ผู้ดูแลที่ล็อกอินอยู่ (null = ไม่ได้ล็อกอิน, session หมดอายุ หรือบัญชีถูกระงับ)
export async function getAdmin() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.adminSession.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!session || session.expiresAt <= new Date() || session.user.status !== "active") return null;
  return session.user;
}

export async function isAdmin() {
  return (await getAdmin()) !== null;
}

// ผู้ดูแลที่ล็อกอินและมีสิทธิ์ action ในเมนู module (null = ไม่มีสิทธิ์)
export async function getAdminWith(module: ModuleKey, action: Action) {
  const user = await getAdmin();
  if (!user) return null;
  if (user.role === "owner") return user; // เจ้าของระบบทำได้ทุกอย่าง
  return sanitizePerms(user.permissions)[module]?.includes(action) ? user : null;
}
