import { NextResponse } from "next/server";
import type { AdminUser as DbAdminUser } from "@/generated/prisma/client";
import { getAdmin, hasPerm } from "@/lib/admin-auth";
import { ACTIONS, MODULES, type Action, type ModuleKey } from "@/lib/permissions";

// ตรวจสิทธิ์ใน API หลังบ้าน (/api/admin/*)
// · ไม่ได้ล็อกอิน / session หมดอายุ → 401 (SessionWatch พาไปหน้าเข้าสู่ระบบ)
// · ล็อกอินแล้วแต่ไม่มีสิทธิ์ → 403 (ไม่ถูกพาออกจากระบบ แสดงข้อความแทน)
// ใช้: const g = await adminApi("orders", "view"); if (g.denied) return g.denied; const admin = g.admin;

export type AdminApiResult = { admin: DbAdminUser; denied: null } | { admin: null; denied: NextResponse };

export function forbidden(module: ModuleKey, action: Action) {
  const a = ACTIONS.find((x) => x.key === action)?.label ?? action;
  const m = MODULES.find((x) => x.key === module)?.label ?? module;
  return NextResponse.json({ message: `ไม่มีสิทธิ์${a}ในเมนู "${m}"` }, { status: 403 });
}

/** ต้องมีสิทธิ์ (module, action) และทุกคู่ใน more เช่น adminApi("products", "view", ["control", "view"]) */
export async function adminApi(module: ModuleKey, action: Action, ...more: [ModuleKey, Action][]): Promise<AdminApiResult> {
  const admin = await getAdmin();
  if (!admin) return { admin: null, denied: NextResponse.json({ message: "Unauthorized" }, { status: 401 }) };
  for (const [m, a] of [[module, action] as [ModuleKey, Action], ...more]) {
    if (!hasPerm(admin, m, a)) return { admin: null, denied: forbidden(m, a) };
  }
  return { admin, denied: null };
}

/** ข้อมูลผู้ทำสำหรับ audit() */
export const actorOf = (u: { id: string; email: string }) => ({ id: u.id, email: u.email });
