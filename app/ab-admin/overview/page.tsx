import Link from "next/link";
import { IBM_Plex_Sans_Thai } from "next/font/google";

const plex = IBM_Plex_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600"],
});

type OrderStatus = "pending" | "shipping" | "done" | "cancelled";

type Overview = {
  stats: { label: string; value: string; change: number; note: string }[];
  sales: { label: string; value: number }[];
  todo: { label: string; count: number; href: string }[];
  orders: {
    id: string;
    customer: string;
    amount: number;
    status: OrderStatus;
    time: string;
  }[];
};

// TODO: เปลี่ยนเป็นดึงข้อมูลจริงจากฐานข้อมูล (ข้อมูลด้านล่างเป็นตัวอย่าง)
async function getOverview(): Promise<Overview> {
  const day = new Intl.DateTimeFormat("th-TH", {
    weekday: "short",
    timeZone: "Asia/Bangkok",
  });
  const values = [41200, 38900, 52600, 47300, 61800, 73500, 58400];
  const sales = values.map((value, i) => {
    const d = new Date(Date.now() - (6 - i) * 86400000);
    return { label: day.format(d), value };
  });

  return {
    stats: [
      { label: "ยอดขายวันนี้", value: "฿58,400", change: -20.5, note: "เทียบกับเมื่อวาน" },
      { label: "คำสั่งซื้อใหม่", value: "37", change: 12, note: "เทียบกับเมื่อวาน" },
      { label: "ลูกค้าใหม่", value: "9", change: 28.6, note: "เทียบกับเมื่อวาน" },
      { label: "สินค้าใกล้หมด", value: "6", change: 0, note: "ต่ำกว่าจุดสั่งซื้อ" },
    ],
    sales,
    todo: [
      { label: "คำสั่งซื้อรอตรวจสอบการชำระเงิน", count: 8, href: "/ab-admin/orders" },
      { label: "คำสั่งซื้อรอจัดส่ง", count: 14, href: "/ab-admin/orders" },
      { label: "สินค้าใกล้หมดสต็อก", count: 6, href: "/ab-admin/products" },
    ],
    orders: [
      { id: "#10482", customer: "สมชาย ใจดี", amount: 2490, status: "pending", time: "10 นาทีที่แล้ว" },
      { id: "#10481", customer: "บริษัท ภูผา จำกัด", amount: 18900, status: "shipping", time: "42 นาทีที่แล้ว" },
      { id: "#10480", customer: "วริศรา แก้วมณี", amount: 1290, status: "done", time: "1 ชั่วโมงที่แล้ว" },
      { id: "#10479", customer: "ธนกฤต พงษ์ไทย", amount: 5600, status: "pending", time: "2 ชั่วโมงที่แล้ว" },
      { id: "#10478", customer: "ปิยะนุช ศรีสุข", amount: 840, status: "cancelled", time: "3 ชั่วโมงที่แล้ว" },
    ],
  };
}

const statusMap: Record<OrderStatus, { label: string; cls: string }> = {
  pending: { label: "รอชำระเงิน", cls: "bg-[#fff4d6] text-[#7a5300]" },
  shipping: { label: "กำลังจัดส่ง", cls: "bg-[#dfeafb] text-[#174d9c]" },
  done: { label: "สำเร็จ", cls: "bg-[#ddf3e5] text-[#1b6e3c]" },
  cancelled: { label: "ยกเลิก", cls: "bg-[#eceff1] text-[#5b6b78]" },
};

const baht = (n: number) => "฿" + n.toLocaleString("th-TH");

export default async function AdminOverviewPage() {
  const data = await getOverview();
  const max = Math.max(...data.sales.map((s) => s.value));
  const total = data.sales.reduce((a, s) => a + s.value, 0);
  const today = new Intl.DateTimeFormat("th-TH", {
    dateStyle: "full",
    timeZone: "Asia/Bangkok",
  }).format(new Date());

  return (
    <main className={`${plex.className} min-h-dvh text-[#15222c]`}>
      <div className="mx-auto max-w-6xl px-5 pb-16 pt-8 md:px-8 md:pt-10">
        <header className="mb-8">
          <h1 className="text-3xl font-semibold">ภาพรวม</h1>
          <p className="mt-2 text-[#5b6b78]">{today}</p>
        </header>

        {/* ตัวเลขหลัก */}
        <dl className="grid grid-cols-2 overflow-hidden rounded-lg border border-[#d5dce1] bg-white lg:grid-cols-4">
          {data.stats.map((s, i) => (
            <div
              key={s.label}
              className={`p-5 ${i % 2 === 1 ? "border-l" : ""} ${
                i >= 2 ? "border-t lg:border-t-0" : ""
              } ${i > 0 ? "lg:border-l" : ""} border-[#d5dce1]`}
            >
              <dt className="text-sm text-[#5b6b78]">{s.label}</dt>
              <dd className="mt-2 text-3xl font-semibold tabular-nums">
                {s.value}
              </dd>
              <p className="mt-2 text-sm text-[#5b6b78]">
                {s.change !== 0 && (
                  <span
                    className={`font-medium ${
                      s.change > 0 ? "text-[#1b6e3c]" : "text-[#b3261e]"
                    }`}
                  >
                    {s.change > 0 ? "เพิ่มขึ้น" : "ลดลง"}{" "}
                    {Math.abs(s.change).toLocaleString("th-TH")}%{" "}
                  </span>
                )}
                {s.note}
              </p>
            </div>
          ))}
        </dl>

        <div className="mt-8 grid gap-8 lg:grid-cols-[3fr_2fr]">
          {/* ยอดขาย 7 วัน */}
          <section aria-labelledby="sales-h">
            <div className="flex items-baseline justify-between">
              <h2 id="sales-h" className="text-lg font-semibold">
                ยอดขาย 7 วันล่าสุด
              </h2>
              <p className="text-sm text-[#5b6b78]">
                รวม <span className="font-medium text-[#15222c]">{baht(total)}</span>
              </p>
            </div>
            <ul
              className="mt-5 flex h-56 items-end gap-2 border-b border-[#9fb0bc] sm:gap-4"
              aria-label="กราฟแท่งยอดขายรายวัน"
            >
              {data.sales.map((s, i) => {
                const last = i === data.sales.length - 1;
                return (
                  <li
                    key={i}
                    className="flex h-full flex-1 flex-col justify-end"
                  >
                    <span className="mb-1.5 text-center text-xs tabular-nums text-[#5b6b78]">
                      {Math.round(s.value / 1000)}k
                    </span>
                    <div
                      className={`rounded-t ${last ? "bg-[#1d5fbf]" : "bg-[#b7c9e4]"}`}
                      style={{ height: `${(s.value / max) * 82}%` }}
                      title={`${s.label} ${baht(s.value)}`}
                    />
                  </li>
                );
              })}
            </ul>
            <ul className="mt-2 flex gap-2 sm:gap-4" aria-hidden="true">
              {data.sales.map((s, i) => (
                <li key={i} className="flex-1 text-center text-sm text-[#5b6b78]">
                  {s.label}
                </li>
              ))}
            </ul>
          </section>

          {/* สิ่งที่ต้องทำ */}
          <section aria-labelledby="todo-h">
            <h2 id="todo-h" className="text-lg font-semibold">
              งานที่รอดำเนินการ
            </h2>
            <ul className="mt-3 divide-y divide-[#d5dce1] border-y border-[#d5dce1]">
              {data.todo.map((t) => (
                <li key={t.label}>
                  <Link
                    href={t.href}
                    className="flex items-center justify-between gap-4 py-3.5 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d5fbf]"
                  >
                    <span>{t.label}</span>
                    <span className="min-w-8 rounded-full bg-[#0f2a3a] px-2.5 py-0.5 text-center text-sm font-medium tabular-nums text-white">
                      {t.count}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* คำสั่งซื้อล่าสุด */}
        <section className="mt-10" aria-labelledby="orders-h">
          <div className="flex items-baseline justify-between">
            <h2 id="orders-h" className="text-lg font-semibold">
              คำสั่งซื้อล่าสุด
            </h2>
            <Link
              href="/ab-admin/orders"
              className="text-sm font-medium text-[#1d5fbf] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d5fbf]"
            >
              ดูคำสั่งซื้อทั้งหมด
            </Link>
          </div>
          <div className="mt-3 overflow-x-auto rounded-lg border border-[#d5dce1] bg-white">
            <table className="w-full min-w-[34rem] text-left">
              <thead>
                <tr className="border-b border-[#d5dce1] text-sm text-[#5b6b78]">
                  <th scope="col" className="px-4 py-3 font-medium">เลขที่</th>
                  <th scope="col" className="px-4 py-3 font-medium">ลูกค้า</th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">ยอดรวม</th>
                  <th scope="col" className="px-4 py-3 font-medium">สถานะ</th>
                  <th scope="col" className="px-4 py-3 font-medium">เวลา</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e6ebee]">
                {data.orders.map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-3 font-medium tabular-nums">{o.id}</td>
                    <td className="px-4 py-3">{o.customer}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{baht(o.amount)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded px-2 py-0.5 text-sm ${statusMap[o.status].cls}`}
                      >
                        {statusMap[o.status].label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-[#5b6b78]">{o.time}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
