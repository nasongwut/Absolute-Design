import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import AdminLoading from "../loading";
import { adminFont as plex } from "@/components/admin/font";
import { getAdminWith } from "@/lib/admin-auth";
import { RANGES, getPageReport, getReport, pageLabel, type RangeDays, type Report } from "@/lib/analytics/report";
import { DEVICE_LABEL, SOURCE_TYPE_LABEL } from "@/lib/analytics/source";
import PageDetail from "./PageDetail";
import { Bar, DailyChart, TYPE_COLOR, card, detailHref, nf, timeFmt } from "./ui";

// สถิติการเข้าชมเว็บไซต์ — ข้อมูลจากตาราง page_views (เก็บโดย /api/track)
// ?path=/th/xxx → รายละเอียดของหน้านั้น (PageDetail) · ?all=1 → แสดงทุกหน้า

function change(cur: number, prev: number) {
  if (prev === 0) return cur > 0 ? { text: "ใหม่", cls: "text-[#1b6e3c]" } : { text: "–", cls: "text-[#53696b]" };
  const p = Math.round(((cur - prev) / prev) * 1000) / 10;
  return { text: `${p > 0 ? "+" : ""}${p}%`, cls: p > 0 ? "text-[#1b6e3c]" : p < 0 ? "text-[#b3261e]" : "text-[#53696b]" };
}

export default function StatsPage({ searchParams }: PageProps<"/ab-admin/stats">) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <Stats searchParams={searchParams} />
    </Suspense>
  );
}

async function Stats({ searchParams }: { searchParams: PageProps<"/ab-admin/stats">["searchParams"] }) {
  await connection();
  if (!(await getAdminWith("overview", "view")))
    return (
      <main className={`${plex.className} mx-auto max-w-6xl px-5 pt-10 text-[#10292b] md:px-8`}>
        <p className="rounded-lg bg-[#fdecea] px-4 py-3 text-[#b3261e]">ไม่มีสิทธิ์ดูสถิติการเข้าชม</p>
      </main>
    );
  const sp = await searchParams;
  const raw = Number(sp.days);
  const days = (RANGES as readonly number[]).includes(raw) ? (raw as RangeDays) : 30;
  const path = typeof sp.path === "string" ? sp.path : "";
  // รับเฉพาะหน้าเว็บไซต์ /th/... หรือ /en/... (กันลิงก์ "เปิดหน้านี้" ชี้ออกนอกเว็บ เช่น //evil.com)
  if (/^\/(th|en)(\/|$)/.test(path) && path.length <= 500 && !/[\\\s]/.test(path))
    return <PageDetail r={await getPageReport(days, path)} />;
  const r = await getReport(days);
  return <Dashboard r={r} all={sp.all === "1"} />;
}

function Dashboard({ r, all }: { r: Report; all: boolean }) {
  const empty = r.cur.views === 0 && r.prev.views === 0;
  const totalVisits = r.types.reduce((a, t) => a + t.visits, 0);
  const totalDevices = r.devices.reduce((a, d) => a + d.visitors, 0);
  const totalLangs = r.langs.reduce((a, l) => a + l.views, 0);
  const shownPages = all ? r.pages : r.pages.slice(0, 20);
  const maxSection = Math.max(1, ...r.sections.map((x) => x.views));

  const kpis = [
    { label: "ผู้เข้าชม", hint: "นับไม่ซ้ำรายวัน", cur: r.cur.visitors, prev: r.prev.visitors },
    { label: "การเข้าชม", hint: "จำนวนครั้งที่เข้ามาที่เว็บ", cur: r.cur.visits, prev: r.prev.visits },
    { label: "การเปิดหน้า", hint: "จำนวนหน้าที่ถูกเปิดทั้งหมด", cur: r.cur.views, prev: r.prev.views },
  ];
  const perVisit = r.cur.visits ? Math.round((r.cur.views / r.cur.visits) * 10) / 10 : 0;

  return (
    <main className={`${plex.className} min-h-dvh text-[#10292b]`}>
      <div className="mx-auto max-w-6xl px-5 pb-16 pt-8 md:px-8 md:pt-10">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold">สถิติการเข้าชม</h1>
            <p className="mt-2 text-[#53696b]">
              ผู้เข้าชมเว็บไซต์และที่มา {r.days} วันล่าสุด · ตอนนี้มีผู้เข้าชม{" "}
              <span className="font-semibold text-[#10292b]">{nf.format(r.live)}</span> คน (5 นาทีล่าสุด)
            </p>
          </div>
          <nav aria-label="ช่วงเวลา" className="flex rounded-xl border border-[#c4d7d7] bg-white p-1">
            {RANGES.map((d) => (
              <Link
                key={d}
                href={`/ab-admin/stats?days=${d}`}
                aria-current={d === r.days ? "page" : undefined}
                className={`rounded-lg px-4 py-1.5 text-sm font-medium ${d === r.days ? "bg-[#008080] text-white" : "text-[#3d5456] hover:bg-[#f3f9f9]"}`}
              >
                {d} วัน
              </Link>
            ))}
          </nav>
        </header>

        {empty && (
          <p className={`${card} mb-8 px-5 py-4 text-[#53696b]`}>
            ยังไม่มีข้อมูลการเข้าชม — ระบบเริ่มเก็บสถิติตั้งแต่ติดตั้งฟีเจอร์นี้ (ไม่นับตอนผู้ดูแลล็อกอินอยู่ ลองเปิดเว็บไซต์ในหน้าต่างไม่ระบุตัวตน)
          </p>
        )}

        {/* ตัวเลขหลัก */}
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {kpis.map((k) => {
            const c = change(k.cur, k.prev);
            return (
              <div key={k.label} className={`${card} p-5`}>
                <dt className="text-sm text-[#53696b]">{k.label}</dt>
                <dd className="mt-2 text-3xl font-semibold tabular-nums">{nf.format(k.cur)}</dd>
                <p className="mt-2 text-sm text-[#53696b]">
                  <span className={`font-medium ${c.cls}`}>{c.text}</span> เทียบ {r.days} วันก่อนหน้า
                </p>
                <p className="mt-0.5 text-xs text-[#8aa0a2]">{k.hint}</p>
              </div>
            );
          })}
          <div className={`${card} p-5`}>
            <dt className="text-sm text-[#53696b]">หน้าต่อการเข้าชม</dt>
            <dd className="mt-2 text-3xl font-semibold tabular-nums">{perVisit}</dd>
            <p className="mt-2 text-sm text-[#53696b]">เฉลี่ยเปิดกี่หน้าในการเข้ามาแต่ละครั้ง</p>
          </div>
        </dl>

        {/* กราฟรายวัน */}
        <section aria-labelledby="daily-h" className={`${card} mt-8 p-5`}>
          <h2 id="daily-h" className="text-lg font-semibold">
            ผู้เข้าชมรายวัน
          </h2>
          <DailyChart series={r.series} days={r.days} />
        </section>

        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          {/* มาจากไหน */}
          <section aria-labelledby="src-h" className={`${card} p-5`}>
            <h2 id="src-h" className="text-lg font-semibold">
              มาจากเว็บไหน
            </h2>
            <p className="mt-1 text-sm text-[#53696b]">นับจากหน้าแรกที่เข้ามาในแต่ละครั้ง</p>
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
                      <span className="shrink-0 tabular-nums">
                        {nf.format(s.visits)} <span className="text-xs text-[#53696b]">ครั้ง</span>
                      </span>
                    </div>
                    <div className="mt-1">
                      <Bar value={s.visits} max={r.sources[0].visits} cls={TYPE_COLOR[s.sourceType] ?? "bg-[#b3dede]"} />
                    </div>
                    {/* เข้ามาที่หน้าไหน */}
                    <p className="mt-1 text-xs leading-relaxed text-[#53696b]">
                      เข้าที่:{" "}
                      {(r.landing[`${s.sourceType}:${s.source}`] ?? []).slice(0, 3).map((l, i) => (
                        <span key={l.path}>
                          {i > 0 && " · "}
                          <Link href={detailHref(r.days, l.path)} className="hover:text-[#008080] hover:underline">
                            {pageLabel(l.path)}
                          </Link>{" "}
                          ({nf.format(l.visits)})
                        </span>
                      ))}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* ประเภทช่องทาง */}
          <section aria-labelledby="type-h" className={`${card} p-5`}>
            <h2 id="type-h" className="text-lg font-semibold">
              ช่องทาง
            </h2>
            {totalVisits === 0 ? (
              <p className="mt-4 text-[#53696b]">ยังไม่มีข้อมูล</p>
            ) : (
              <>
                <div className="mt-4 flex h-3 overflow-hidden rounded-full" aria-hidden="true">
                  {r.types.map((t) => (
                    <div key={t.sourceType} className={TYPE_COLOR[t.sourceType]} style={{ width: `${(t.visits / totalVisits) * 100}%` }} />
                  ))}
                </div>
                <ul className="mt-4 space-y-2">
                  {r.types.map((t) => (
                    <li key={t.sourceType} className="flex items-center justify-between gap-3 text-sm">
                      <span className="flex items-center gap-2">
                        <span className={`h-2.5 w-2.5 rounded-full ${TYPE_COLOR[t.sourceType]}`} aria-hidden="true" />
                        {SOURCE_TYPE_LABEL[t.sourceType] ?? t.sourceType}
                      </span>
                      <span className="tabular-nums">
                        {nf.format(t.visits)}{" "}
                        <span className="text-xs text-[#53696b]">({Math.round((t.visits / totalVisits) * 100)}%)</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}

            <h3 className="mt-6 font-semibold">อุปกรณ์</h3>
            <ul className="mt-2 space-y-2">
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

            <h3 className="mt-6 font-semibold">ภาษา</h3>
            <ul className="mt-2 space-y-2">
              {r.langs.map((l) => (
                <li key={l.lang} className="text-sm">
                  <div className="flex justify-between">
                    <span>{l.lang === "th" ? "ไทย" : l.lang === "en" ? "อังกฤษ" : l.lang}</span>
                    <span className="tabular-nums">{totalLangs ? Math.round((l.views / totalLangs) * 100) : 0}%</span>
                  </div>
                  <Bar value={l.views} max={totalLangs} />
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* หมวดที่เข้าบ่อย */}
        <section aria-labelledby="sec-h" className={`${card} mt-8 p-5`}>
          <h2 id="sec-h" className="text-lg font-semibold">
            หมวดที่เข้าบ่อย
          </h2>
          {r.sections.length === 0 ? (
            <p className="mt-4 text-[#53696b]">ยังไม่มีข้อมูล</p>
          ) : (
            <ul className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2">
              {r.sections.map((x) => (
                <li key={x.section} className="text-sm">
                  <div className="flex justify-between gap-3">
                    <span className="font-medium">
                      {x.section} <span className="text-xs font-normal text-[#8aa0a2]">{nf.format(x.pages)} หน้า</span>
                    </span>
                    <span className="tabular-nums">
                      {nf.format(x.views)} <span className="text-xs text-[#53696b]">ครั้ง</span>
                    </span>
                  </div>
                  <Bar value={x.views} max={maxSection} />
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* ทุกหน้า */}
        <section aria-labelledby="pages-h" className="mt-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="pages-h" className="text-lg font-semibold">
              หน้าที่มีคนเข้าชม {all ? `ทั้งหมด ${nf.format(r.pages.length)} หน้า` : "มากที่สุด"}
            </h2>
            <p className="text-sm text-[#53696b]">กดชื่อหน้าเพื่อดูรายละเอียด: มาจากไหน ไปหน้าไหนต่อ</p>
          </div>
          <div className={`${card} mt-3 overflow-x-auto`}>
            {r.pages.length === 0 ? (
              <p className="px-4 py-8 text-center text-[#53696b]">ยังไม่มีข้อมูล</p>
            ) : (
              <table className="w-full min-w-[40rem] text-left">
                <thead>
                  <tr className="border-b border-[#d4e3e3] bg-[#f6fbfb] text-sm text-[#53696b]">
                    <th scope="col" className="w-10 px-4 py-3 font-medium">#</th>
                    <th scope="col" className="px-4 py-3 font-medium">หน้า</th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">ผู้เข้าชม</th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">เปิดหน้า</th>
                    <th scope="col" className="px-4 py-3 text-right font-medium" title="จำนวนครั้งที่หน้านี้เป็นหน้าแรกที่เข้ามา">
                      เป็นหน้าแรก
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e3eded]">
                  {shownPages.map((p, i) => (
                    <tr key={p.path} className="hover:bg-[#f3f9f9]">
                      <td className="px-4 py-3 text-sm tabular-nums text-[#8aa0a2]">{i + 1}</td>
                      <td className="px-4 py-3">
                        <Link href={detailHref(r.days, p.path)} className="font-medium hover:text-[#008080] hover:underline">
                          {pageLabel(p.path)}
                        </Link>
                        <a href={p.path} target="_blank" rel="noreferrer" className="ml-2 text-xs text-[#8aa0a2] hover:text-[#008080]">
                          {p.path} ↗
                        </a>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{nf.format(p.visitors)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{nf.format(p.views)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{nf.format(p.entries)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          {r.pages.length > 20 && (
            <Link
              href={all ? `/ab-admin/stats?days=${r.days}` : `/ab-admin/stats?days=${r.days}&all=1#pages-h`}
              className="mt-3 inline-block text-sm font-medium text-[#008080] hover:underline"
            >
              {all ? "แสดงแค่ 20 อันดับแรก" : `ดูทั้งหมด ${nf.format(r.pages.length)} หน้า`}
            </Link>
          )}
        </section>

        {/* การเข้าชมล่าสุด */}
        <section aria-labelledby="visits-h" className="mt-8">
          <h2 id="visits-h" className="text-lg font-semibold">
            การเข้าชมล่าสุด
          </h2>
          <p className="mt-1 text-sm text-[#53696b]">แต่ละครั้งเปิดหน้าไหนบ้างตามลำดับ (30 ครั้งล่าสุด)</p>
          <div className={`${card} mt-3 divide-y divide-[#e3eded]`}>
            {r.visits.length === 0 ? (
              <p className="px-4 py-8 text-center text-[#53696b]">ยังไม่มีข้อมูล</p>
            ) : (
              r.visits.map((v) => (
                <div key={`${v.start}-${v.paths[0]}`} className="px-4 py-3">
                  <p className="text-xs text-[#53696b]">
                    {timeFmt.format(new Date(v.start))} · {v.source || "เข้าตรง"} · {DEVICE_LABEL[v.device] ?? v.device} ·{" "}
                    {nf.format(v.paths.length)} หน้า
                  </p>
                  <p className="mt-1 text-sm leading-relaxed">
                    {v.paths.map((path, i) => (
                      <span key={i}>
                        {i > 0 && <span className="px-1.5 text-[#8aa0a2]">→</span>}
                        <Link href={detailHref(r.days, path)} className="hover:text-[#008080] hover:underline">
                          {pageLabel(path)}
                        </Link>
                      </span>
                    ))}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>

        {/* แคมเปญ */}
        {r.campaigns.length > 0 && (
          <section aria-labelledby="utm-h" className="mt-8">
            <h2 id="utm-h" className="text-lg font-semibold">
              แคมเปญ (UTM)
            </h2>
            <div className={`${card} mt-3 overflow-x-auto`}>
              <table className="w-full min-w-[34rem] text-left">
                <thead>
                  <tr className="border-b border-[#d4e3e3] bg-[#f6fbfb] text-sm text-[#53696b]">
                    <th scope="col" className="px-4 py-3 font-medium">แคมเปญ</th>
                    <th scope="col" className="px-4 py-3 font-medium">แหล่ง / สื่อ</th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">การเข้าชม</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e3eded]">
                  {r.campaigns.map((c, i) => (
                    <tr key={i}>
                      <td className="px-4 py-3 font-medium">{c.campaign || "–"}</td>
                      <td className="px-4 py-3 text-sm text-[#53696b]">
                        {c.source || "–"} / {c.medium || "–"}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{nf.format(c.visits)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <p className="mt-8 text-xs leading-relaxed text-[#8aa0a2]">
          เก็บสถิติโดยไม่ใช้ cookie และไม่เก็บ IP (ใช้รหัสที่เปลี่ยนทุกวัน) จึงนับผู้เข้าชมไม่ซ้ำได้รายวันเท่านั้น ·
          ไม่นับบอท ผู้ดูแลที่ล็อกอินอยู่ และเบราว์เซอร์ที่เปิด Do Not Track · เก็บข้อมูลย้อนหลังประมาณ 13 เดือน
        </p>
      </div>
    </main>
  );
}
