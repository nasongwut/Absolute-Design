import { NextResponse } from "next/server";
import { getAdmin, getAdminWith } from "@/lib/admin-auth";
import type { Action } from "@/lib/permissions";

// ระบบควบคุมบริษัทใช้การเข้าสู่ระบบหลังบ้านเดิม (admin_session) + สิทธิ์ "control" (ระบบควบคุมบริษัท)

/** ผู้ใช้ที่ login อยู่และมีสิทธิ์ดูระบบควบคุมบริษัท (null = ไม่มี) — แทน getCurrentUser() ของต้นทาง */
export async function getCurrentUser() {
  const u = await getAdminWith("control", "view");
  return u ? { id: u.id, name: u.name, email: u.email } : null;
}

/** ใช้ใน server action: ไม่ได้ login หรือไม่มีสิทธิ์ → throw (action ไม่ทำงาน) */
export async function requireControl(action: Action = "edit") {
  const u = await getAdminWith("control", action);
  if (!u) throw new Error(action === "view" ? "ไม่มีสิทธิ์ดูระบบควบคุมบริษัท" : "ไม่มีสิทธิ์แก้ไขระบบควบคุมบริษัท");
  return u;
}

/** ใช้ใน API route: คืน response 401/403 ถ้าไม่มีสิทธิ์ (null = ผ่าน) */
export async function controlApiDenied(action: Action = "view") {
  if (!(await getAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await getAdminWith("control", action))) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  return null;
}
