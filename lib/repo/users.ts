import bcrypt from "bcryptjs";
import type { AdminUser as DbAdminUser } from "@/generated/prisma/client";
import { sanitizePerms, type AdminUser } from "@/lib/permissions";

export const toAdminUser = (u: DbAdminUser): AdminUser => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  status: u.status,
  permissions: sanitizePerms(u.permissions),
  lastLogin: u.lastLoginAt?.toISOString() ?? null,
  createdAt: u.createdAt.toISOString(),
  hasPassword: Boolean(u.passwordHash),
});

// รหัสผ่านไม่บังคับ (ว่าง = ไม่เปลี่ยน) ถ้ากรอกต้อง 8–72 ตัว (bcrypt ใช้ได้สูงสุด 72 ไบต์)
export async function parsePassword(raw: unknown): Promise<{ hash?: string; error?: string }> {
  const pw = typeof raw === "string" ? raw : "";
  if (!pw) return {};
  if (pw.length < 8) return { error: "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร" };
  if (new TextEncoder().encode(pw).length > 72) return { error: "รหัสผ่านยาวเกินไป" };
  return { hash: await bcrypt.hash(pw, 12) };
}
