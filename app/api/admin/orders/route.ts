import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { orders } from "@/lib/orders-store";

export async function GET() {
  if (!(await isAdmin()))
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  // ใหม่สุดก่อน
  const sorted = [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return NextResponse.json(sorted);
}
