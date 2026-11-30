"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { PublicWork } from "@/lib/site/works";
import type { WorkCategory } from "@/lib/works";

// รายการผลงาน: ปุ่มเลือกหมวด + แบ่งหน้า 6 รายการ (เหมือนต้นแบบ)
// จำหมวด/หน้าไว้ใน URL (?category=repair&page=2) เพื่อกดกลับมาจากหน้ารายละเอียดแล้วอยู่ที่เดิม
const c = { "data-astro-cid-dg5c2hnf": "" };
const PAGE_SIZE = 6;
const CATS: WorkCategory[] = ["control", "repair"];

type Texts = {
  control: string;
  repair: string;
  chooseCategory: string;
  count: string;
  viewDetails: string;
  empty: string;
  previous: string;
  next: string;
  pagination: string;
};

const fill = (tpl: string, v: Record<string, number>) => tpl.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m));

export default function PortfolioBrowser({ works, t, base }: { works: PublicWork[]; t: Texts; base: string }) {
  const [category, setCategory] = useState<WorkCategory>("control");
  const [page, setPage] = useState(1);
  const grid = useRef<HTMLDivElement>(null);

  // อ่านหมวด/หน้าจาก URL ครั้งแรก
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const cat = q.get("category");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ค่าเริ่มต้นจาก URL มีเฉพาะฝั่งเบราว์เซอร์
    if (cat === "control" || cat === "repair") setCategory(cat);
    const p = Number(q.get("page"));
    if (Number.isInteger(p) && p > 0) setPage(p);
  }, []);

  const matches = works.filter((w) => w.category === category);
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const current = Math.min(Math.max(1, page), pages);
  const shown = matches.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  function go(cat: WorkCategory, p: number, scroll = false) {
    setCategory(cat);
    setPage(p);
    const q = new URLSearchParams({ category: cat, page: String(p) });
    window.history.replaceState(null, "", `?${q}`);
    if (scroll) grid.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  const nums = [...new Set([1, pages, current - 1, current, current + 1].filter((n) => n >= 1 && n <= pages))].sort((a, b) => a - b);
  const pageBtn = "page-button rounded-lg border border-slate-200 px-4 py-2";
  const query = `?category=${category}&page=${current}`;

  return (
    <>
      <div className="flex flex-wrap justify-center gap-3 mb-8" role="group" aria-label={t.chooseCategory} {...c}>
        {CATS.map((cat) => (
          <button
            key={cat}
            type="button"
            data-work-filter={cat}
            aria-pressed={cat === category}
            className="work-filter rounded-xl border border-slate-200 px-5 py-3 font-bold"
            onClick={() => go(cat, 1)}
            {...c}
          >
            {t[cat]}
          </button>
        ))}
      </div>
      <p id="work-count" className="text-sm text-slate-500 mb-5" aria-live="polite" {...c}>
        {fill(t.count, { n: matches.length, page: current, pages })}
      </p>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6" id="work-grid" ref={grid} {...c}>
        {shown.map((w) => (
          <article key={w.slug} className="work-card rounded-2xl border border-slate-200 overflow-hidden bg-white" data-category={w.category} {...c}>
            <Link
              href={`${base}/${encodeURIComponent(w.slug)}${query}`}
              className="work-link text-left w-full h-full flex flex-col"
              aria-label={`${t.viewDetails.replace(/\s*[→↗]\s*$/, "")}: ${w.title}`}
              {...c}
            >
              {w.coverUrl && (
                // eslint-disable-next-line @next/next/no-img-element -- รูปผลงานจากหลังบ้าน
                <img src={w.coverUrl} alt={w.title} className="w-full h-56 object-contain bg-slate-50" loading="lazy" {...c} />
              )}
              <div className="p-5 flex flex-col flex-1" {...c}>
                <span className="text-xs font-bold text-[#008080] mb-2" {...c}>
                  {t[w.category]}
                </span>
                <h2 className="text-lg font-bold text-slate-900 mb-3" {...c}>
                  {w.title}
                </h2>
                <span className="text-sm font-bold text-[#008080] mt-auto" {...c}>
                  {t.viewDetails}
                </span>
              </div>
            </Link>
          </article>
        ))}
      </div>
      <p id="work-empty" hidden={matches.length > 0} className="py-12 text-center text-slate-500" {...c}>
        {t.empty}
      </p>
      <nav id="work-pagination" className="flex flex-wrap justify-center items-center gap-2 mt-8" aria-label={t.pagination} {...c}>
        {pages > 1 && (
          <>
            <button type="button" className={pageBtn} disabled={current === 1} onClick={() => go(category, current - 1, true)}>
              {t.previous}
            </button>
            {nums.map((n, i) => (
              <span key={n} className="contents">
                {i > 0 && n - nums[i - 1] > 1 && <span>…</span>}
                <button
                  type="button"
                  className={pageBtn}
                  aria-current={n === current ? "page" : undefined}
                  onClick={() => go(category, n, true)}
                >
                  {n}
                </button>
              </span>
            ))}
            <button type="button" className={pageBtn} disabled={current === pages} onClick={() => go(category, current + 1, true)}>
              {t.next}
            </button>
          </>
        )}
      </nav>
    </>
  );
}
