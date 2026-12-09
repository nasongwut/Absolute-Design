import { NextResponse } from "next/server";
import { adminApi } from "@/lib/admin-api";
import { prisma } from "@/lib/prisma";
import { orderInclude, toOrder } from "@/lib/repo/orders";

export async function GET() {
  const auth = await adminApi("orders", "view");
  if (auth.denied) return auth.denied;
  // ใหม่สุดก่อน
  const orders = await prisma.order.findMany({
    orderBy: { createdAt: "desc" },
    include: orderInclude,
    take: 500,
  });
  return NextResponse.json(orders.map(toOrder));
}
