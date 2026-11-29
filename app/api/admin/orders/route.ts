import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { orderInclude, toOrder } from "@/lib/repo/orders";

export async function GET() {
  if (!(await isAdmin()))
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  // ใหม่สุดก่อน
  const orders = await prisma.order.findMany({
    orderBy: { createdAt: "desc" },
    include: orderInclude,
    take: 500,
  });
  return NextResponse.json(orders.map(toOrder));
}
