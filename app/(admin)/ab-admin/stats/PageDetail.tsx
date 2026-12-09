import Link from "next/link";
import { adminFont as plex } from "@/components/admin/font";
import { RANGES, pageLabel, type PageReport } from "@/lib/analytics/report";
import { DEVICE_LABEL, SOURCE_TYPE_LABEL } from "@/lib/analytics/source";
import { Bar, DailyChart, TYPE_COLOR, card, detailHref, nf } from "./ui";

// รายละเอียดสถิติของหน้าเดียว: /ab-admin/stats?days=30&path=/th/products

function Flow({ title, empty, rows, days }: { title: string; empty: string; rows: PageReport["prev"]; days: number }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <section className={`${card} p-5`}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-4 text-[#53696b]">ยังไม่มีข้อมูล</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {rows.map((r) => (
            <li key={r.other}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                {r.other ? (
                  <Link href={detailHref(days, r.other)} className="min-w-0 truncate font-medium hover:text-[#008080] hover:underline">
                    {pageLabel(r.other)} <span className="text-xs font-normal text-[#8aa0a2]">{r.other}</span>
                  </Link>
                ) : (
                  <span className="text-[#53696b]">{empty}</span>
                )}
                <span className="shrink-0 tabular-nums">{nf.format(r.n)}</span>
              </div>
              <div className="mt-1">
                <Bar value={r.n} max={max} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function PageDetail({ r }: { r: PageReport }) {
  const totalDevices = r.devices.reduce((a, d) => a + d.visitors, 0);
  const maxSrc = Math.max(1, ...r.sources.map((s) => s.visits));
  const kpis = [
    { label: "ผู้เข้าชม", value: r.totals.visitors },
    { label: "เปิดหน้า", value: r.totals.views },
    { label: "เข้ามาที่หน้านี้เป็นหน้าแรก", value: r.totals.entries },
  ];
  return (
    <main className={`${plex.className} min-h-dvh text-[#10292b]`}>
      <div className="mx-auto max-w-6xl px-5 pb-16 pt-8 md:px-8 md:pt-10">
        <Link href={`/ab-admin/stats?days=${r.days}`} className="text-sm text-[#008080] hover:underline">
          ← สถิติการเข้าชมทั้งหมด
        </Link>
        <header className="mb-8 mt-3 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-3xl font-semibold">{pageLabel(r.path)}</h1>
            <p className="mt-2 break-all text-[#53696b]">
              {r.path} ·{" "}
              {/^\/(th|en)(\/|$)/.test(r.path) && (
                <a href={r.path} target="_blank" rel="noreferrer" className="text-[#008080] hover:underline">
                  เปิดหน้านี้ ↗
                </a>
              )}
            </p>
          </div>
          <nav aria-label="ช่วงเวลา" className="flex rounded-xl border border-[#c4d7d7] bg-white p-1">
            {RANGES.map((d) => (
              <Link
                key={d}
                href={detailHref(d, r.path)}
                aria-current={d === r.days ? "page" : undefined}
                className={`rounded-lg px-4 py-1.5 text-sm font-medium ${d === r.days ? "bg-[#008080] text-white" : "text-[#3d5456] hover:bg-[#f3f9f9]"}`}
              >
                {d} วัน
              </Link>
            ))}
          </nav>
        </header>

        <dl className="grid gap-4 sm:grid-cols-3">
          {kpis.map((k) => (
            <div key={k.label} className={`${card} p-5`}>
              <dt className="text-sm text-[#53696b]">{k.label}</dt>
              <dd className="mt-2 text-3xl font-semibold tabular-nums">{nf.format(k.value)}</dd>
            </div>
          ))}
        </dl>

        <section className={`${card} mt-8 p-5`}>
          <h2 className="text-lg font-semibold">ผู้เข้าชมหน้านี้รายวัน</h2>
          <DailyChart series={r.series} days={r.days} />
        </section>

        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          <Flow title="มาจากหน้าไหนก่อน" empty="เข้ามาที่หน้านี้เลย (หน้าแรกของการเข้าชม)" rows={r.prev} days={r.days} />
          <Flow title="ไปหน้าไหนต่อ" empty="ออกจากเว็บไซต์" rows={r.next} days={r.days} />

          <section className={`${card} p-5`}>
            <h2 className="text-lg font-semibold">มาจากเว็บไหน</h2>
            <p className="mt-1 text-sm text-[#53696b]">เฉพาะครั้งที่หน้านี้เป็นหน้าแรกที่เข้ามา</p>
            {r.sources.length === 0 ? (
              <p className="mt-4 text-[#53696b]">ยังไม่มีข้อมูล</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {r.sources.map((s) => (
                  <li key={`${s.sourceType}:${s.source}`}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate">
                        <span className="font-medium">{s.source || "เข้าตรง / ไม่ทราบที่มา"}</span>
                        <span className="ml-2 text-xs text-[#53696b]">{SOURCE_TYPE_LABEL[s.sourceType] ?? s.sourceType}</span>
                      </span>
                      <span className="shrink-0 tabular-nums">{nf.format(s.visits)}</span>
                    </div>
                    <div className="mt-1">
                      <Bar value={s.visits} max={maxSrc} cls={TYPE_COLOR[s.sourceType] ?? "bg-[#b3dede]"} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={`${card} p-5`}>
            <h2 className="text-lg font-semibold">อุปกรณ์</h2>
            {r.devices.length === 0 ? (
              <p className="mt-4 text-[#53696b]">ยังไม่มีข้อมูล</p>
            ) : (
              <ul className="mt-4 space-y-2">
                {r.devices.map((d) => (
                  <li key={d.device} className="text-sm">
                    <div className="flex justify-between">
                      <span>{DEVICE_LABEL[d.device] ?? d.device}</span>
                      <span className="tabular-nums">{totalDevices ? Math.round((d.visitors / totalDevices) * 100) : 0}%</span>
                    </div>
                    <Bar value={d.visitors} max={totalDevices} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
