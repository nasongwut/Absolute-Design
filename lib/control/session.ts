import { NextResponse } from "next/server";
import { getAdmin, getAdminWith } from "@/lib/admin-auth";
import type { Action } from "@/lib/permissions";

// ระบบควบคุมบริษัทใช้การเข้าสู่ระบบหลังบ้านเดิม (admin_session) + สิทธิ์ "control" (ระบบควบคุมบริษัท)

/** ผู้ใช้ที่ login อยู่และมีสิทธิ์ดูระบบควบคุมบริษัท (null = ไม่มี) — แทน getCurrentUser() ของต้นทาง */
export async function getCurrentUser() {
  const u = await getAdminWith("control", "view");
  return u ? { id: u.id, name: u.name, email: u.email } : null;
}

/**
 * ใช้ในทุกหน้า (page.tsx) ก่อนดึงข้อมูล: false → หน้าคืน null
 * จำเป็นเพราะ Next render layout กับ page พร้อมกัน — การตรวจใน layout อย่างเดียว
 * ยังส่งข้อมูลของ page ไปกับ response ได้ แม้หน้าจอจะแสดงว่า "ไม่มีสิทธิ์"
 */
export async function canViewControl() {
  return (await getAdminWith("control", "view")) !== null;
}

const DENIED: Record<Action, string> = {
  view: "ไม่มีสิทธิ์ดูระบบควบคุมบริษัท",
  create: "ไม่มีสิทธิ์เพิ่มข้อมูลในระบบควบคุมบริษัท",
  edit: "ไม่มีสิทธิ์แก้ไขระบบควบคุมบริษัท",
  delete: "ไม่มีสิทธิ์ลบข้อมูลในระบบควบคุมบริษัท",
};

/**
 * ใช้ใน server action: ไม่ได้ login หรือไม่มีสิทธิ์ → throw (action ไม่ทำงาน)
 * ใช้ระดับสิทธิ์ให้ตรงกับงาน: "create" = สร้างรายการใหม่ · "edit" = แก้ไขรายการเดิม · "delete" = ลบ / ล้างข้อมูล
 */
export async function requireControl(action: Action = "edit") {
  const u = await getAdminWith("control", action);
  if (!u) throw new Error(DENIED[action]);
  return u;
}

/** มีสิทธิ์ระดับนี้ในระบบควบคุมบริษัทหรือไม่ (ไม่ throw — ใช้ตัดสินใจว่าจะแสดง/คำนวณข้อมูลบางส่วนหรือไม่) */
export async function canControl(action: Action) {
  return (await getAdminWith("control", action)) !== null;
}

/** ใช้ใน API route: คืน response 401/403 ถ้าไม่มีสิทธิ์ (null = ผ่าน) */
export async function controlApiDenied(action: Action = "view") {
  if (!(await getAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await getAdminWith("control", action))) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  return null;
}
