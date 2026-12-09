import bcrypt from "bcryptjs";
import { Prisma, type AdminUser as DbAdminUser } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { ROLES, clonePerms, sanitizePerms, type AdminUser } from "@/lib/permissions";

export const toAdminUser = (u: DbAdminUser): AdminUser => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  status: u.status,
  // เจ้าของระบบ = สิทธิ์ครบทุกเมนูเสมอ (แม้ค่าที่เก็บไว้จะเก่ากว่าเมนูใหม่)
  permissions: u.role === "owner" ? clonePerms(ROLES.owner.permissions) : sanitizePerms(u.permissions),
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

export class UserRuleError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

// ทำงานใน transaction ระดับ Serializable (กันสองคนเปลี่ยนสิทธิ์เจ้าของระบบพร้อมกันจนไม่เหลือเจ้าของ)
// ชนกับ transaction อื่น (P2034 / 40001) → ลองใหม่ 1 ครั้ง
export async function runSerializable<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await prisma.$transaction(fn, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (e) {
      const code = (e as { code?: string }).code;
      const msg = String((e as Error).message ?? "");
      const conflict = code === "P2034" || code === "40001" || /could not serialize|40001/i.test(msg);
      if (!conflict || attempt >= 1) {
        if (conflict) throw new UserRuleError("มีการแก้ไขผู้ใช้งานพร้อมกัน กรุณาลองอีกครั้ง", 409);
        throw e;
      }
    }
  }
}

/** เจ้าของระบบที่ใช้งานอยู่ คนอื่นนอกจาก exceptId (นับใน transaction) */
export const countOtherActiveOwners = (tx: Prisma.TransactionClient, exceptId: string) =>
  tx.adminUser.count({ where: { role: "owner", status: "active", id: { not: exceptId } } });
