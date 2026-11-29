import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { orders } from "@/lib/orders-store";
import { CARRIERS, TRANSITIONS, type OrderAction } from "@/lib/orders";

const bad = (message: string, status = 400) => NextResponse.json({ message }, { status });

// body: { action: "confirm_payment" | "ship" | "complete" | "cancel", carrier?, trackingNo? }
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAdmin())) return bad("Unauthorized", 401);
  const { id } = await params;
  const order = orders.find((o) => o.id === id);
  if (!order) return bad("ไม่พบคำสั่งซื้อ", 404);

  const body = await req.json().catch(() => null);
  const action = body?.action as OrderAction | undefined;
  const rule = action && TRANSITIONS[action];
  if (!rule) return bad("การดำเนินการไม่ถูกต้อง");
  if (!rule.from.includes(order.status))
    return bad("สถานะปัจจุบันของคำสั่งซื้อไม่รองรับการดำเนินการนี้", 409);

  if (action === "ship") {
    const carrier = String(body.carrier ?? "");
    const trackingNo = String(body.trackingNo ?? "").trim();
    if (!(CARRIERS as readonly string[]).includes(carrier)) return bad("กรุณาเลือกขนส่ง");
    if (!/^[A-Za-z0-9-]{6,30}$/.test(trackingNo))
      return bad("เลขพัสดุต้องเป็นตัวอักษรหรือตัวเลข 6–30 ตัว");
    order.carrier = carrier;
    order.trackingNo = trackingNo;
  }

  order.status = rule.to;
  order.history.push({ status: rule.to, at: new Date().toISOString() });
  return NextResponse.json(order);
}
