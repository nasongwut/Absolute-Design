// ชนิดข้อมูลและค่าคงที่ของคำสั่งซื้อ ใช้ร่วมกันทั้งหน้าเว็บและ API

export type OrderStatus = "pending" | "paid" | "shipping" | "done" | "cancelled";

export const STATUS_ORDER: OrderStatus[] = ["pending", "paid", "shipping", "done", "cancelled"];

export const STATUS: Record<OrderStatus, { label: string; cls: string }> = {
  pending: { label: "รอชำระเงิน", cls: "bg-[#fff4d6] text-[#7a5300]" },
  paid: { label: "รอจัดส่ง", cls: "bg-[#e1f0ef] text-[#14585a]" },
  shipping: { label: "กำลังจัดส่ง", cls: "bg-[#dfeafb] text-[#174d9c]" },
  done: { label: "สำเร็จ", cls: "bg-[#ddf3e5] text-[#1b6e3c]" },
  cancelled: { label: "ยกเลิก", cls: "bg-[#eceff1] text-[#5b6b78]" },
};

export const CARRIERS = ["Kerry Express", "Flash Express", "ไปรษณีย์ไทย", "J&T Express"] as const;

export type OrderItem = { name: string; price: number; qty: number };

export type Order = {
  id: string;
  customer: { name: string; phone: string; address: string };
  items: OrderItem[];
  shippingFee: number;
  payment: string;
  status: OrderStatus;
  carrier?: string;
  trackingNo?: string;
  createdAt: string;
  history: { status: OrderStatus; at: string }[];
};

export type OrderAction = "confirm_payment" | "ship" | "complete" | "cancel";

export const TRANSITIONS: Record<OrderAction, { from: OrderStatus[]; to: OrderStatus }> = {
  confirm_payment: { from: ["pending"], to: "paid" },
  ship: { from: ["paid"], to: "shipping" },
  complete: { from: ["shipping"], to: "done" },
  cancel: { from: ["pending", "paid"], to: "cancelled" },
};

export const itemsTotal = (o: Order) => o.items.reduce((s, i) => s + i.price * i.qty, 0);
export const orderTotal = (o: Order) => itemsTotal(o) + o.shippingFee;
export const baht = (n: number) => "฿" + n.toLocaleString("th-TH");

// ค่าตรงกับ enum PaymentMethod ใน prisma/schema.prisma
export type PaymentMethod = "bank_transfer" | "promptpay" | "credit_card" | "cod";
export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  bank_transfer: "โอนผ่านธนาคาร",
  promptpay: "พร้อมเพย์",
  credit_card: "บัตรเครดิต",
  cod: "เก็บเงินปลายทาง",
};
