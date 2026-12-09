import { Suspense } from "react";
import Link from "next/link";
import AdminLoading from "../loading";
import { connection } from "next/server";
import { adminFont as plex } from "@/components/admin/font";
import { prisma } from "@/lib/prisma";
import { getAdminWith } from "@/lib/admin-auth";
import { STATUS, type OrderStatus } from "@/lib/orders";
import { ENQUIRY_STATUS, ENQUIRY_STEPS, type EnquiryStatus } from "@/lib/enquiries";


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
  enquiries: {
    total: number;
    byStatus: Record<EnquiryStatus, number>;
    latest: { id: string; name: string; topic: string; status: EnquiryStatus; files: number; time: string }[];
  };
};

const DAY = 86_400_000;
const TZ_OFFSET = 7 * 3_600_000; // Asia/Bangkok (UTC+7 ไม่มีเวลาออมแสง)
// เวลาเริ่มต้นของวัน (เที่ยงคืนตามเวลาไทย) ย้อนหลัง n วัน
const startOfDay = (now: number, daysAgo = 0) =>
  new Date(Math.floor((now + TZ_OFFSET) / DAY) * DAY - TZ_OFFSET - daysAgo * DAY);

const pct = (today: number, yesterday: number) =>
  yesterday === 0 ? 0 : Math.round(((today - yesterday) / yesterday) * 1000) / 10;

const ago = new Intl.RelativeTimeFormat("th-TH", { numeric: "auto" });
function timeAgo(d: Date, now: number) {
  const min = Math.round((now - d.getTime()) / 60000);
  if (min < 60) return ago.format(-Math.max(min, 0), "minute");
  if (min < 60 * 24) return ago.format(-Math.round(min / 60), "hour");
  return ago.format(-Math.round(min / 1440), "day");
}

async function getOverview(): Promise<Overview> {
  const now = Date.now();
  const today = startOfDay(now);
  const yesterday = startOfDay(now, 1);
  const weekStart = startOfDay(now, 6);

  const [recent, latest, customersToday, customersYesterday, pending, paid, lowStock, enquiryGroups, latestEnquiries] =
    await Promise.all([
      prisma.order.findMany({
        where: { createdAt: { gte: yesterday < weekStart ? yesterday : weekStart } },
        select: { createdAt: true, status: true, shippingFee: true, items: { select: { price: true, qty: true } } },
      }),
      prisma.order.findMany({
        orderBy: { createdAt: "desc" },
        take: 5,
        include: { items: { select: { price: true, qty: true } } },
      }),
      prisma.customer.count({ where: { createdAt: { gte: today } } }),
      prisma.customer.count({ where: { createdAt: { gte: yesterday, lt: today } } }),
      prisma.order.count({ where: { status: "pending" } }),
      prisma.order.count({ where: { status: "paid" } }),
      prisma.product.count({
        where: { isActive: true, stock: { gt: 0 }, AND: { stock: { lte: prisma.product.fields.lowStockAt } } },
      }),
      prisma.enquiry.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.enquiry.findMany({
        orderBy: { createdAt: "desc" },
        take: 5,
        select: { id: true, name: true, topic: true, status: true, createdAt: true, _count: { select: { files: true } } },
      }),
    ]);

  const byStatus = Object.fromEntries(Object.keys(ENQUIRY_STATUS).map((k) => [k, 0])) as Record<EnquiryStatus, number>;
  for (const g of enquiryGroups) byStatus[g.status] = g._count._all;

  const total = (o: { shippingFee: unknown; items: { price: unknown; qty: number }[] }) =>
    o.items.reduce((a, i) => a + Number(i.price) * i.qty, 0) + Number(o.shippingFee);

  // ยอดขาย 7 วันล่าสุด (ไม่นับคำสั่งซื้อที่ยกเลิก)
  const sold = recent.filter((o) => o.status !== "cancelled");
  const dayLabel = new Intl.DateTimeFormat("th-TH", { weekday: "short", timeZone: "Asia/Bangkok" });
  const sales = Array.from({ length: 7 }, (_, i) => {
    const from = startOfDay(now, 6 - i).getTime();
    const value = sold
      .filter((o) => o.createdAt.getTime() >= from && o.createdAt.getTime() < from + DAY)
      .reduce((a, o) => a + total(o), 0);
    return { label: dayLabel.format(new Date(from + DAY / 2)), value };
  });

  const inDay = (o: { createdAt: Date }, from: Date, to?: Date) =>
    o.createdAt >= from && (!to || o.createdAt < to);
  const salesToday = sold.filter((o) => inDay(o, today)).reduce((a, o) => a + total(o), 0);
  const salesYesterday = sold.filter((o) => inDay(o, yesterday, today)).reduce((a, o) => a + total(o), 0);
  const ordersToday = recent.filter((o) => inDay(o, today)).length;
  const ordersYesterday = recent.filter((o) => inDay(o, yesterday, today)).length;

  return {
    stats: [
      { label: "ยอดขายวันนี้", value: baht(salesToday), change: pct(salesToday, salesYesterday), note: "เทียบกับเมื่อวาน" },
      { label: "คำสั่งซื้อใหม่", value: ordersToday.toLocaleString("th-TH"), change: pct(ordersToday, ordersYesterday), note: "เทียบกับเมื่อวาน" },
      { label: "ลูกค้าใหม่", value: customersToday.toLocaleString("th-TH"), change: pct(customersToday, customersYesterday), note: "เทียบกับเมื่อวาน" },
      { label: "สินค้าใกล้หมด", value: lowStock.toLocaleString("th-TH"), change: 0, note: "ถึงจุดแจ้งเตือนสต็อก" },
    ],
    sales,
    todo: [
      { label: "คำสั่งซื้อรอตรวจสอบการชำระเงิน", count: pending, href: "/ab-admin/orders" },
      { label: "คำสั่งซื้อรอจัดส่ง", count: paid, href: "/ab-admin/orders" },
      { label: "สินค้าใกล้หมดสต็อก", count: lowStock, href: "/ab-admin/products?stock=low" },
      { label: "ข้อความติดต่อใหม่ (ยังไม่อ่าน)", count: byStatus.new, href: "/ab-admin/enquiries?status=new" },
      { label: "ลูกค้ารอตอบรับใบเสนอราคา", count: byStatus.quoted, href: "/ab-admin/enquiries?status=quoted" },
      { label: "งานกำลังดำเนินการ", count: byStatus.in_progress, href: "/ab-admin/enquiries?status=in_progress" },
    ],
    orders: latest.map((o) => ({
      id: `#${o.id}`,
      customer: o.customerName,
      amount: total(o),
      status: o.status,
      time: timeAgo(o.createdAt, now),
    })),
    enquiries: {
      total: Object.values(byStatus).reduce((a, n) => a + n, 0),
      byStatus,
      latest: latestEnquiries.map((e) => ({
        id: e.id,
        name: e.name,
        topic: e.topic,
        status: e.status,
        files: e._count.files,
        time: timeAgo(e.createdAt, now),
      })),
    },
  };
}

const statusMap = STATUS;

function baht(n: number) {
  return "฿" + n.toLocaleString("th-TH");
}

// ข้อมูลคำนวณตอนมี request จริง จึงห่อด้วย Suspense ในหน้าเอง
// (ทั้ง /ab-admin และ /ab-admin/overview และตอนกดเปลี่ยนเมนูจะเห็นโครงหน้าทันที)
export default function AdminOverviewPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <Overview />
    </Suspense>
  );
}

async function Overview() {
  await connection();
  // ตรวจสิทธิ์ในหน้าเองก่อนดึงข้อมูล: AdminGuard ใน layout render พร้อมกับหน้านี้
  // (ไม่ได้กั้นข้อมูลของหน้าไม่ให้ไปกับ response) และ proxy.ts ดูแค่ว่ามี cookie
  if (!(await getAdminWith("overview", "view")))
    return (
      <main className={`${plex.className} mx-auto max-w-6xl px-5 pt-10 text-[#10292b] md:px-8`}>
        <p className="rounded-lg bg-[#fdecea] px-4 py-3 text-[#b3261e]">ไม่มีสิทธิ์ดูภาพรวม</p>
      </main>
    );
  const data = await getOverview();
  const max = Math.max(1, ...data.sales.map((s) => s.value));
  const total = data.sales.reduce((a, s) => a + s.value, 0);
  const today = new Intl.DateTimeFormat("th-TH", {
    dateStyle: "full",
    timeZone: "Asia/Bangkok",
  }).format(new Date());

  return (
    <main className={`${plex.className} min-h-dvh text-[#10292b]`}>
      <div className="mx-auto max-w-6xl px-5 pb-16 pt-8 md:px-8 md:pt-10">
        <header className="relative mb-8 overflow-hidden rounded-3xl bg-gradient-to-br from-[#008080] via-[#066a6a] to-[#064f4f] px-6 py-7 text-white shadow-[0_20px_40px_-24px_rgba(6,79,79,0.8)] md:px-8">
          <div className="absolute -right-10 -top-16 h-48 w-48 rounded-full bg-[#ffd866]/15 blur-2xl" aria-hidden="true" />
          <div className="relative flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm text-[#b8e3e3]">{today}</p>
              <h1 className="mt-1 text-3xl font-semibold">ภาพรวม</h1>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/ab-admin/enquiries?status=new"
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#ffd866] px-4 text-sm font-semibold text-[#10292b] shadow-sm transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/50"
              >
                ข้อความใหม่
                <span className="rounded-full bg-[#10292b] px-2 py-0.5 text-xs tabular-nums text-white">{data.enquiries.byStatus.new}</span>
              </Link>
              <a
                href="/th"
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-10 items-center rounded-xl border border-white/30 bg-white/10 px-4 text-sm font-medium text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/50"
              >
                ดูหน้าเว็บไซต์ ↗
              </a>
            </div>
          </div>
        </header>

        {/* ข้อความติดต่อจากเว็บไซต์ */}
        <section className="mb-10" aria-labelledby="enq-h">
          <div className="flex items-baseline justify-between">
            <h2 id="enq-h" className="text-lg font-semibold">
              ข้อความติดต่อจากเว็บไซต์
            </h2>
            <Link
              href="/ab-admin/enquiries"
              className="text-sm font-medium text-[#008080] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008080]"
            >
              ดูข้อความทั้งหมด ({data.enquiries.total.toLocaleString("th-TH")})
            </Link>
          </div>

          {/* จำนวนตามขั้นตอนงาน */}
          <ol className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-7" aria-label="จำนวนข้อความตามขั้นตอน">
            {[...ENQUIRY_STEPS, "cancelled" as const].map((s, i) => (
              <li key={s}>
                <Link
                  href={`/ab-admin/enquiries?status=${s}`}
                  className="flex h-full flex-col rounded-2xl border border-[#d4e3e3] bg-white shadow-[0_1px_3px_rgba(16,41,43,0.06)] px-3 py-2.5 hover:border-[#008080] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008080]"
                >
                  <span className="text-xs text-[#53696b]">
                    {s === "cancelled" ? "" : `${i + 1}. `}
                    {ENQUIRY_STATUS[s].label}
                  </span>
                  <span className="mt-1 text-2xl font-semibold tabular-nums">{data.enquiries.byStatus[s]}</span>
                </Link>
              </li>
            ))}
          </ol>

          <div className="mt-3 overflow-x-auto rounded-2xl border border-[#d4e3e3] bg-white shadow-[0_1px_3px_rgba(16,41,43,0.06)]">
            {data.enquiries.latest.length === 0 ? (
              <p className="px-4 py-8 text-center text-[#53696b]">ยังไม่มีข้อความติดต่อ</p>
            ) : (
              <table className="w-full min-w-[34rem] text-left">
                <thead>
                  <tr className="border-b border-[#d4e3e3] bg-[#f6fbfb] text-sm text-[#53696b]">
                    <th scope="col" className="px-4 py-3 font-medium">ลูกค้า</th>
                    <th scope="col" className="px-4 py-3 font-medium">เรื่อง</th>
                    <th scope="col" className="px-4 py-3 font-medium">ขั้นตอน</th>
                    <th scope="col" className="px-4 py-3 font-medium">เวลา</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e3eded]">
                  {data.enquiries.latest.map((e) => (
                    <tr key={e.id} className="hover:bg-[#f3f9f9]">
                      <td className="px-4 py-3">
                        <Link href={`/ab-admin/enquiries?id=${e.id}`} className={`hover:underline ${e.status === "new" ? "font-semibold" : ""}`}>
                          {e.name}
                        </Link>
                        {e.files > 0 && <span className="ml-2 text-sm text-[#53696b]">📎 {e.files}</span>}
                      </td>
                      <td className="px-4 py-3 text-sm text-[#53696b]">{e.topic || "–"}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-block rounded px-2 py-0.5 text-sm ${ENQUIRY_STATUS[e.status].cls}`}>{ENQUIRY_STATUS[e.status].label}</span>
                      </td>
                      <td className="px-4 py-3 text-sm text-[#53696b]">{e.time}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>


        {/* ตัวเลขหลัก */}
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {data.stats.map((s, i) => (
            <div
              key={s.label}
              className="relative overflow-hidden rounded-2xl border border-[#d4e3e3] bg-white p-5 shadow-[0_1px_3px_rgba(16,41,43,0.06)]"
            >
              <span
                className={`absolute inset-x-0 top-0 h-1 ${["bg-[#008080]", "bg-[#2a9d8f]", "bg-[#ffd866]", "bg-[#e07a5f]"][i % 4]}`}
                aria-hidden="true"
              />
              <dt className="text-sm text-[#53696b]">{s.label}</dt>
              <dd className="mt-2 text-3xl font-semibold tabular-nums text-[#10292b]">
                {s.value}
              </dd>
              <p className="mt-2 text-sm text-[#53696b]">
                {s.change !== 0 && (
                  <span
                    className={`mr-1 inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                      s.change > 0 ? "bg-[#ddf3e5] text-[#1b6e3c]" : "bg-[#fdecea] text-[#b3261e]"
                    }`}
                  >
                    {s.change > 0 ? "▲" : "▼"} {Math.abs(s.change).toLocaleString("th-TH")}%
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
              <p className="text-sm text-[#53696b]">
                รวม <span className="font-medium text-[#10292b]">{baht(total)}</span>
              </p>
            </div>
            <ul
              className="mt-5 flex h-56 items-end gap-2 border-b border-[#9cbfbf] sm:gap-4"
              aria-label="กราฟแท่งยอดขายรายวัน"
            >
              {data.sales.map((s, i) => {
                const last = i === data.sales.length - 1;
                return (
                  <li
                    key={i}
                    className="flex h-full flex-1 flex-col justify-end"
                  >
                    <span className="mb-1.5 text-center text-xs tabular-nums text-[#53696b]">
                      {Math.round(s.value / 1000)}k
                    </span>
                    <div
                      className={`rounded-t ${last ? "bg-[#008080]" : "bg-[#b3dede]"}`}
                      style={{ height: `${(s.value / max) * 82}%` }}
                      title={`${s.label} ${baht(s.value)}`}
                    />
                  </li>
                );
              })}
            </ul>
            <ul className="mt-2 flex gap-2 sm:gap-4" aria-hidden="true">
              {data.sales.map((s, i) => (
                <li key={i} className="flex-1 text-center text-sm text-[#53696b]">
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
            <ul className="mt-3 divide-y divide-[#d4e3e3] border-y border-[#d4e3e3]">
              {data.todo.map((t) => (
                <li key={t.label}>
                  <Link
                    href={t.href}
                    className="flex items-center justify-between gap-4 py-3.5 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008080]"
                  >
                    <span>{t.label}</span>
                    <span className={`min-w-8 rounded-full px-2.5 py-0.5 text-center text-sm font-semibold tabular-nums ${t.count > 0 ? "bg-[#ffd866] text-[#10292b]" : "bg-[#e3eded] text-[#53696b]"}`}>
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
              className="text-sm font-medium text-[#008080] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008080]"
            >
              ดูคำสั่งซื้อทั้งหมด
            </Link>
          </div>
          <div className="mt-3 overflow-x-auto rounded-2xl border border-[#d4e3e3] bg-white shadow-[0_1px_3px_rgba(16,41,43,0.06)]">
            <table className="w-full min-w-[34rem] text-left">
              <thead>
                <tr className="border-b border-[#d4e3e3] bg-[#f6fbfb] text-sm text-[#53696b]">
                  <th scope="col" className="px-4 py-3 font-medium">เลขที่</th>
                  <th scope="col" className="px-4 py-3 font-medium">ลูกค้า</th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">ยอดรวม</th>
                  <th scope="col" className="px-4 py-3 font-medium">สถานะ</th>
                  <th scope="col" className="px-4 py-3 font-medium">เวลา</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e3eded]">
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
                    <td className="px-4 py-3 text-sm text-[#53696b]">{o.time}</td>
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
