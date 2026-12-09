import { NextResponse } from "next/server";
import { adminApi } from "@/lib/admin-api";
import { ccProductOptions } from "@/lib/stock-link";

// GET /api/admin/products/cc-options — Part No. จากระบบควบคุมบริษัท สำหรับผูกกับสินค้าบนเว็บ
// ข้อมูลสต็อกภายใน → ต้องมีทั้งสิทธิ์ "สินค้า > ดู" และ "ระบบควบคุมบริษัท > ดู" (ไม่ส่งหมายเหตุสต็อก)
export async function GET() {
  const auth = await adminApi("products", "view", ["control", "view"]);
  if (auth.denied) return auth.denied;
  return NextResponse.json(await ccProductOptions());
}
