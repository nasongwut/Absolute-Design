import { NextResponse } from "next/server";
import { headers } from "next/headers";
import type { AdminUser as DbAdminUser } from "@/generated/prisma/client";
import { getAdmin, hasPerm } from "@/lib/admin-auth";
import { audit } from "@/lib/audit";
import { ACTIONS, MODULES, type Action, type ModuleKey } from "@/lib/permissions";

// ตรวจสิทธิ์ใน API หลังบ้าน (/api/admin/*)
// · ไม่ได้ล็อกอิน / session หมดอายุ → 401 (SessionWatch พาไปหน้าเข้าสู่ระบบ)
// · ล็อกอินแล้วแต่ไม่มีสิทธิ์ → 403 (ไม่ถูกพาออกจากระบบ แสดงข้อความแทน) + บันทึก audit "authz.denied"
// ใช้: const g = await adminApi("orders", "view"); if (g.denied) return g.denied; const admin = g.admin;

export type AdminApiResult = { admin: DbAdminUser; denied: null } | { admin: null; denied: NextResponse };

export function forbidden(module: ModuleKey, action: Action) {
  const a = ACTIONS.find((x) => x.key === action)?.label ?? action;
  const m = MODULES.find((x) => x.key === module)?.label ?? module;
  return NextResponse.json({ message: `ไม่มีสิทธิ์${a}ในเมนู "${m}"` }, { status: 403 });
}

// กัน log ท่วม: บันทึกการถูกปฏิเสธสิทธิ์ได้ไม่เกิน 1 ครั้ง / นาที ต่อ (ผู้ใช้, เมนู, สิทธิ์) ต่อ process
const DENY_LOG_EVERY_MS = 60_000;
const denyLogged = new Map<string, number>();

/** บันทึก audit "authz.denied" (จำกัดความถี่ในหน่วยความจำ) — path มาจาก header ที่ proxy.ts ตั้งให้ */
export async function auditDenied(admin: { id: string; email: string }, module: ModuleKey | string, action: Action | string) {
  const now = Date.now();
  const key = `${admin.id}|${module}|${action}`;
  const last = denyLogged.get(key);
  if (last !== undefined && now - last < DENY_LOG_EVERY_MS) return;
  denyLogged.set(key, now);
  if (denyLogged.size > 5000) {
    for (const [k, t] of denyLogged) if (now - t >= DENY_LOG_EVERY_MS) denyLogged.delete(k);
  }
  let path = "";
  try {
    path = ((await headers()).get("x-admin-path") ?? "").slice(0, 200);
  } catch {
    // นอก request
  }
  await audit("authz.denied", { actor: actorOf(admin), target: path, detail: { module, action, path } });
}

/** ต้องมีสิทธิ์ (module, action) และทุกคู่ใน more เช่น adminApi("products", "view", ["control", "view"]) */
export async function adminApi(module: ModuleKey, action: Action, ...more: [ModuleKey, Action][]): Promise<AdminApiResult> {
  const admin = await getAdmin();
  if (!admin) return { admin: null, denied: NextResponse.json({ message: "Unauthorized" }, { status: 401 }) };
  for (const [m, a] of [[module, action] as [ModuleKey, Action], ...more]) {
    if (!hasPerm(admin, m, a)) {
      await auditDenied(admin, m, a);
      return { admin: null, denied: forbidden(m, a) };
    }
  }
  return { admin, denied: null };
}

/** ข้อมูลผู้ทำสำหรับ audit() */
export const actorOf = (u: { id: string; email: string }) => ({ id: u.id, email: u.email });
