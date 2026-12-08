import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { ccProductOptions } from "@/lib/stock-link";

// GET /api/admin/products/cc-options — Part No. จากระบบควบคุมบริษัท สำหรับผูกกับสินค้าบนเว็บ
export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await ccProductOptions());
}
