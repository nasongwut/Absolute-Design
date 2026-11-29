import { prisma } from "@/lib/prisma";
import { PAYMENT_LABEL, type Order } from "@/lib/orders";

export const orderInclude = {
  items: { orderBy: { id: "asc" } },
  history: { orderBy: { createdAt: "asc" } },
} as const;

type DbOrder = NonNullable<Awaited<ReturnType<typeof findOrder>>>;
const findOrder = (id: number) => prisma.order.findUnique({ where: { id }, include: orderInclude });

// แปลงจากฐานข้อมูลเป็นรูปแบบที่หน้าเว็บใช้ (id เป็นข้อความ, ราคาเป็น number)
export function toOrder(o: DbOrder): Order {
  return {
    id: String(o.id),
    customer: { name: o.customerName, phone: o.customerPhone, address: o.shipAddress },
    items: o.items.map((i) => ({ name: i.name, price: Number(i.price), qty: i.qty })),
    shippingFee: Number(o.shippingFee),
    payment: PAYMENT_LABEL[o.paymentMethod],
    status: o.status,
    carrier: o.carrier ?? undefined,
    trackingNo: o.trackingNo ?? undefined,
    createdAt: o.createdAt.toISOString(),
    history: o.history.map((h) => ({ status: h.status, at: h.createdAt.toISOString() })),
  };
}

export { findOrder };
