"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { IBM_Plex_Sans_Thai } from "next/font/google";
import {
  CARRIERS,
  STATUS,
  STATUS_ORDER,
  baht,
  itemsTotal,
  orderTotal,
  type Order,
  type OrderAction,
  type OrderStatus,
} from "@/lib/orders";

const plex = IBM_Plex_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600"],
});

const PAGE_SIZE = 10;

const inputCls =
  "h-11 w-full rounded-md border border-[#c9d2d9] bg-white px-3.5 text-[#15222c] placeholder:text-[#8a98a3] " +
  "focus-visible:border-[#1d5fbf] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/30";

const fmt = new Intl.DateTimeFormat("th-TH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Bangkok",
});

function Badge({ status }: { status: OrderStatus }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-sm ${STATUS[status].cls}`}>
      {STATUS[status].label}
    </span>
  );
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [tab, setTab] = useState<"all" | OrderStatus>("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [carrier, setCarrier] = useState<string>(CARRIERS[0]);
  const [tracking, setTracking] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    fetch("/api/admin/orders")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setOrders)
      .catch(() => setLoadError("โหลดคำสั่งซื้อไม่สำเร็จ"))
      .finally(() => setLoading(false));
  }, []);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: orders.length };
    for (const o of orders) c[o.status] = (c[o.status] ?? 0) + 1;
    return c;
  }, [orders]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase().replace(/^#/, "");
    return orders.filter(
      (o) =>
        (tab === "all" || o.status === tab) &&
        (!s || o.id.includes(s) || o.customer.name.toLowerCase().includes(s))
    );
  }, [orders, tab, q]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const selected = orders.find((o) => o.id === selectedId) ?? null;

  function open(o: Order) {
    setSelectedId(o.id);
    setCarrier(CARRIERS[0]);
    setTracking("");
    setMsg(null);
  }
  const close = () => !busy && setSelectedId(null);

  useEffect(() => {
    if (!selectedId) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && setSelectedId(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, busy]);

  async function act(o: Order, action: OrderAction, success: string) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/orders/${o.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, carrier, trackingNo: tracking }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setMsg({ ok: false, text: data.message ?? "ดำเนินการไม่สำเร็จ" });
      setOrders((list) => list.map((x) => (x.id === o.id ? data : x)));
      setMsg({ ok: true, text: success });
    } catch {
      setMsg({ ok: false, text: "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองอีกครั้ง" });
    } finally {
      setBusy(false);
    }
  }

  const tabs: { key: "all" | OrderStatus; label: string }[] = [
    { key: "all", label: "ทั้งหมด" },
    ...STATUS_ORDER.map((s) => ({ key: s, label: STATUS[s].label })),
  ];

  const primaryBtn =
    "h-11 rounded-md bg-[#1d5fbf] px-5 font-semibold text-white hover:bg-[#174d9c] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/40 disabled:cursor-not-allowed disabled:bg-[#9fb4d3]";

  return (
    <main className={`${plex.className} min-h-dvh text-[#15222c]`}>
      <div className="mx-auto max-w-6xl px-5 pb-16 pt-8 md:px-8 md:pt-10">
        <header className="mb-6">
          <h1 className="text-3xl font-semibold">คำสั่งซื้อ</h1>
          <p className="mt-2 text-[#5b6b78]">
            {loading ? "กำลังโหลด..." : `คำสั่งซื้อทั้งหมด ${orders.length} รายการ`}
          </p>
        </header>

        {loadError && (
          <div role="alert" className="mb-4 rounded-md border border-[#f2b8b5] bg-[#fdecea] px-3.5 py-3 text-sm text-[#b3261e]">
            {loadError}
          </div>
        )}

        {/* แท็บสถานะ */}
        <div className="-mx-1 mb-4 flex gap-1 overflow-x-auto border-b border-[#d5dce1] px-1" role="group" aria-label="กรองตามสถานะ">
          {tabs.map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setTab(t.key);
                  setPage(1);
                }}
                className={`-mb-px flex h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-[0.95rem] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d5fbf] ${
                  active
                    ? "border-[#1d5fbf] font-semibold text-[#15222c]"
                    : "border-transparent text-[#5b6b78] hover:text-[#15222c]"
                }`}
              >
                {t.label}
                <span className="rounded-full bg-[#e3e9ed] px-2 text-sm tabular-nums">
                  {counts[t.key] ?? 0}
                </span>
              </button>
            );
          })}
        </div>

        <input
          type="search"
          aria-label="ค้นหาคำสั่งซื้อ"
          placeholder="ค้นหาเลขที่คำสั่งซื้อหรือชื่อลูกค้า"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          className={`${inputCls} mb-4 sm:max-w-sm`}
        />

        <div className="overflow-x-auto rounded-lg border border-[#d5dce1] bg-white">
          <table className="w-full min-w-[46rem] text-left">
            <thead>
              <tr className="border-b border-[#d5dce1] text-sm text-[#5b6b78]">
                <th scope="col" className="px-4 py-3 font-medium">เลขที่</th>
                <th scope="col" className="px-4 py-3 font-medium">ลูกค้า</th>
                <th scope="col" className="px-4 py-3 font-medium">วันที่สั่งซื้อ</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">ยอดรวม</th>
                <th scope="col" className="px-4 py-3 font-medium">สถานะ</th>
                <th scope="col" className="px-4 py-3"><span className="sr-only">จัดการ</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e6ebee]">
              {rows.map((o) => (
                <tr key={o.id}>
                  <td className="px-4 py-3 font-medium tabular-nums">#{o.id}</td>
                  <td className="px-4 py-3">
                    <p>{o.customer.name}</p>
                    <p className="text-sm text-[#5b6b78]">{o.items.reduce((n, i) => n + i.qty, 0)} ชิ้น</p>
                  </td>
                  <td className="px-4 py-3 text-sm text-[#5b6b78]">{fmt.format(new Date(o.createdAt))}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{baht(orderTotal(o))}</td>
                  <td className="px-4 py-3"><Badge status={o.status} /></td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => open(o)}
                      className="h-9 rounded-md border border-[#c9d2d9] px-3 text-sm font-medium hover:bg-[#f7f9fa] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/30"
                    >
                      ดูรายละเอียด
                    </button>
                  </td>
                </tr>
              ))}
              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-[#5b6b78]">
                    {q || tab !== "all" ? "ไม่พบคำสั่งซื้อที่ตรงกับตัวกรอง" : "ยังไม่มีคำสั่งซื้อ"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {filtered.length > PAGE_SIZE && (
          <div className="mt-4 flex items-center justify-between gap-3 text-sm text-[#5b6b78]">
            <p>
              แสดง {(current - 1) * PAGE_SIZE + 1}–{Math.min(current * PAGE_SIZE, filtered.length)} จาก{" "}
              {filtered.length} รายการ
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={current <= 1}
                onClick={() => setPage(current - 1)}
                className="h-10 rounded-md border border-[#c9d2d9] bg-white px-4 text-[#15222c] hover:bg-[#f7f9fa] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/30 disabled:opacity-50"
              >
                ก่อนหน้า
              </button>
              <button
                type="button"
                disabled={current >= pages}
                onClick={() => setPage(current + 1)}
                className="h-10 rounded-md border border-[#c9d2d9] bg-white px-4 text-[#15222c] hover:bg-[#f7f9fa] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/30 disabled:opacity-50"
              >
                ถัดไป
              </button>
            </div>
          </div>
        )}
      </div>

      {/* รายละเอียดคำสั่งซื้อ */}
      {selected && (
        <div className="fixed inset-0 z-50">
          <button type="button" aria-label="ปิดหน้าต่าง" onClick={close} className="absolute inset-0 bg-black/50" />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-title"
            className={`${plex.className} absolute inset-y-0 right-0 flex w-full max-w-2xl flex-col bg-white text-[#15222c]`}
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#d5dce1] px-6 py-4">
              <div className="flex flex-wrap items-center gap-3">
                <h2 id="order-title" className="text-xl font-semibold">คำสั่งซื้อ #{selected.id}</h2>
                <Badge status={selected.status} />
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={close}
                className="h-9 shrink-0 rounded-md px-3 text-sm text-[#5b6b78] hover:bg-[#f1f4f6] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/30"
              >
                ปิด
              </button>
            </div>

            <div className="flex-1 space-y-8 overflow-y-auto px-6 py-6">
              {msg && (
                <div
                  role={msg.ok ? "status" : "alert"}
                  className={`rounded-md border px-3.5 py-3 text-sm ${
                    msg.ok
                      ? "border-[#b9e2c8] bg-[#ddf3e5] text-[#1b6e3c]"
                      : "border-[#f2b8b5] bg-[#fdecea] text-[#b3261e]"
                  }`}
                >
                  {msg.text}
                </div>
              )}

              <section aria-labelledby="o-customer">
                <h3 id="o-customer" className="mb-2 font-semibold">ลูกค้า</h3>
                <p>{selected.customer.name}</p>
                <p className="text-[#5b6b78]">{selected.customer.phone}</p>
                <p className="mt-1 max-w-[52ch] leading-relaxed text-[#5b6b78]">{selected.customer.address}</p>
              </section>

              <section aria-labelledby="o-items">
                <h3 id="o-items" className="mb-2 font-semibold">รายการสินค้า</h3>
                <div className="overflow-x-auto rounded-lg border border-[#d5dce1]">
                  <table className="w-full min-w-[26rem] text-left">
                    <thead>
                      <tr className="border-b border-[#d5dce1] bg-[#f7f9fa] text-sm text-[#5b6b78]">
                        <th scope="col" className="px-4 py-2.5 font-medium">สินค้า</th>
                        <th scope="col" className="px-4 py-2.5 text-right font-medium">ราคา</th>
                        <th scope="col" className="px-4 py-2.5 text-right font-medium">จำนวน</th>
                        <th scope="col" className="px-4 py-2.5 text-right font-medium">รวม</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e6ebee]">
                      {selected.items.map((i) => (
                        <tr key={i.name}>
                          <td className="px-4 py-3">{i.name}</td>
                          <td className="px-4 py-3 text-right tabular-nums">{baht(i.price)}</td>
                          <td className="px-4 py-3 text-right tabular-nums">{i.qty}</td>
                          <td className="px-4 py-3 text-right tabular-nums">{baht(i.price * i.qty)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <dl className="ml-auto mt-3 grid max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 tabular-nums">
                  <dt className="text-[#5b6b78]">ยอดสินค้า</dt>
                  <dd className="text-right">{baht(itemsTotal(selected))}</dd>
                  <dt className="text-[#5b6b78]">ค่าจัดส่ง</dt>
                  <dd className="text-right">{selected.shippingFee ? baht(selected.shippingFee) : "ฟรี"}</dd>
                  <dt className="border-t border-[#d5dce1] pt-2 font-semibold">ยอดรวม</dt>
                  <dd className="border-t border-[#d5dce1] pt-2 text-right text-lg font-semibold">
                    {baht(orderTotal(selected))}
                  </dd>
                </dl>
                <p className="mt-2 text-sm text-[#5b6b78]">ชำระเงินด้วย {selected.payment}</p>
              </section>

              {/* การจัดส่ง */}
              {selected.status === "paid" && (
                <section aria-labelledby="o-ship">
                  <h3 id="o-ship" className="mb-2 font-semibold">บันทึกการจัดส่ง</h3>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="flex flex-col">
                      <label htmlFor="carrier" className="mb-1.5 text-sm font-medium">ขนส่ง</label>
                      <select id="carrier" className={inputCls} value={carrier} onChange={(e) => setCarrier(e.target.value)}>
                        {CARRIERS.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-col">
                      <label htmlFor="tracking" className="mb-1.5 text-sm font-medium">เลขพัสดุ</label>
                      <input id="tracking" className={inputCls} value={tracking} onChange={(e) => setTracking(e.target.value)} />
                    </div>
                  </div>
                </section>
              )}
              {selected.trackingNo && (
                <section aria-labelledby="o-track">
                  <h3 id="o-track" className="mb-2 font-semibold">การจัดส่ง</h3>
                  <p>{selected.carrier}</p>
                  <p className="tabular-nums text-[#5b6b78]">เลขพัสดุ {selected.trackingNo}</p>
                </section>
              )}

              <section aria-labelledby="o-history">
                <h3 id="o-history" className="mb-2 font-semibold">ประวัติสถานะ</h3>
                <ol className="divide-y divide-[#e6ebee] border-y border-[#e6ebee]">
                  {[...selected.history].reverse().map((h, i) => (
                    <li key={i} className="flex items-center justify-between gap-4 py-2.5">
                      <Badge status={h.status} />
                      <span className="text-sm text-[#5b6b78]">{fmt.format(new Date(h.at))}</span>
                    </li>
                  ))}
                </ol>
              </section>
            </div>

            {(selected.status === "pending" || selected.status === "paid" || selected.status === "shipping") && (
              <div className="flex items-center justify-between gap-3 border-t border-[#d5dce1] px-6 py-4">
                {selected.status !== "shipping" ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      window.confirm(`ยกเลิกคำสั่งซื้อ #${selected.id}?`) &&
                      act(selected, "cancel", "ยกเลิกคำสั่งซื้อแล้ว")
                    }
                    className="h-11 rounded-md px-4 text-[#b3261e] hover:bg-[#fdecea] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#b3261e]/25 disabled:opacity-50"
                  >
                    ยกเลิกคำสั่งซื้อ
                  </button>
                ) : (
                  <span />
                )}
                {selected.status === "pending" && (
                  <button type="button" disabled={busy} onClick={() => act(selected, "confirm_payment", "ยืนยันการชำระเงินแล้ว")} className={primaryBtn}>
                    {busy ? "กำลังบันทึก..." : "ยืนยันการชำระเงิน"}
                  </button>
                )}
                {selected.status === "paid" && (
                  <button type="button" disabled={busy || !tracking.trim()} onClick={() => act(selected, "ship", "บันทึกการจัดส่งแล้ว")} className={primaryBtn}>
                    {busy ? "กำลังบันทึก..." : "บันทึกการจัดส่ง"}
                  </button>
                )}
                {selected.status === "shipping" && (
                  <button type="button" disabled={busy} onClick={() => act(selected, "complete", "ปิดคำสั่งซื้อเป็นสำเร็จแล้ว")} className={primaryBtn}>
                    {busy ? "กำลังบันทึก..." : "ยืนยันว่าจัดส่งสำเร็จ"}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
