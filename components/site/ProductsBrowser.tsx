"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PublicProduct } from "@/lib/site/products";
import type { ProductCondition } from "@/lib/products";
import ProductInfo, { conditionLabels, type ProductTexts } from "./ProductInfo";
import { ProductCard } from "./ProductCard";
import { Lucide } from "./icons";

// รายการสินค้า + ตัวกรอง (ค้นหา/หมวด/แบรนด์/สภาพ) + หน้าต่างรายละเอียด (ตามต้นแบบ products-*.html)
const c = { "data-astro-cid-wvoby4lr": "" };
const STORE_KEY = "absolute-product-browse";

type Filters = { q: string; category: string; brand: string; condition: string };
const EMPTY: Filters = { q: "", category: "all", brand: "all", condition: "all" };

const radioLabel = "flex items-center gap-2.5 text-sm text-slate-600 hover:text-[#008080] cursor-pointer select-none";
const groupLabel = "text-xs font-semibold text-slate-500 tracking-wider uppercase font-['Prompt']";

export default function ProductsBrowser({
  products,
  categories,
  hasUncategorized,
  brands,
  conditions,
  t,
  locale,
  contactHref,
  base,
  initialCategory,
}: {
  products: PublicProduct[];
  categories: { id: string; name: string }[];
  hasUncategorized: boolean;
  brands: string[];
  conditions: ProductCondition[];
  t: ProductTexts;
  locale: string;
  contactHref: string;
  base: string; // เช่น /th/products (หน้าสินค้าแต่ละชิ้น = base/<slug>)
  initialCategory?: string; // หน้าหมวดหมู่: เลือกหมวดนี้ไว้ก่อน (ไม่ใช้ตัวกรองที่จำไว้)
}) {
  const start = initialCategory ? { ...EMPTY, category: initialCategory } : EMPTY;
  const [f, setF] = useState<Filters>(start);
  const [open, setOpen] = useState<PublicProduct | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  const conditionLabel = conditionLabels(t);

  // จำตัวกรองไว้เมื่อกลับมาหน้านี้ (เหมือนต้นแบบ)
  useEffect(() => {
    if (initialCategory) return; // หน้าหมวดหมู่ไม่ใช้ตัวกรองที่จำไว้
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORE_KEY) || "null");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- ค่าที่จำไว้มีเฉพาะฝั่งเบราว์เซอร์
      if (saved && typeof saved === "object") setF({ ...EMPTY, ...saved });
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps -- อ่านครั้งเดียวตอนเปิดหน้า
  }, []);
  useEffect(() => {
    if (initialCategory) return;
    try {
      sessionStorage.setItem(STORE_KEY, JSON.stringify(f));
    } catch {}
  }, [f, initialCategory]);

  const shown = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    return products.filter(
      (p) =>
        (!q || p.partNo.toLowerCase().includes(q) || p.title.toLowerCase().includes(q) || p.brand.toLowerCase().includes(q)) &&
        (f.category === "all" || p.categoryId === (f.category === "none" ? "" : f.category)) &&
        (f.brand === "all" || p.brand === f.brand) &&
        (f.condition === "all" || p.condition === f.condition)
    );
  }, [products, f]);

  function show(p: PublicProduct) {
    setOpen(p);
  }
  // เปิดหน้าต่างรายละเอียด + ล็อกการเลื่อนหน้าเว็บด้านหลัง
  const isOpen = open !== null;
  useEffect(() => {
    if (!isOpen) return;
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    const body = document.body.style;
    const prev = body.overflow;
    body.overflow = "hidden";
    return () => {
      body.overflow = prev;
    };
  }, [isOpen]);
  function close() {
    dialog.current?.close();
  }

  const radios = (name: keyof Filters, items: { value: string; label: string }[]) => (
    <div className="space-y-2 font-['Prompt']" {...c}>
      {[{ value: "all", label: t.filter.all }, ...items].map((it) => (
        <label key={it.value} className={radioLabel} {...c}>
          <input
            type="radio"
            name={name}
            value={it.value}
            checked={f[name] === it.value}
            onChange={() => setF((x) => ({ ...x, [name]: it.value }))}
            className="accent-[#008080] w-4 h-4"
            {...c}
          />
          <span {...c}>{it.label}</span>
        </label>
      ))}
    </div>
  );

  return (
    <>
      <section className="py-16 bg-slate-50/50" id="products-catalog-section" {...c}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8" {...c}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8" {...c}>
            <div className="lg:col-span-3 space-y-6" {...c}>
              <div className="p-6 rounded-2xl border border-slate-200 bg-white space-y-6 shadow-md" {...c}>
                <div className="flex items-center justify-between border-b border-slate-150 pb-4" {...c}>
                  <span className="text-sm font-bold text-slate-900 flex items-center gap-2 font-['Prompt']" {...c}>
                    <Lucide name="funnel" cid="wvoby4lr" className="w-4 h-4 text-[#008080]" />
                    {t.filter.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => setF(start)}
                    className="text-xs text-slate-500 hover:text-[#008080] flex items-center gap-1 transition-colors font-['Prompt']"
                    {...c}
                  >
                    <Lucide name="refresh-cw" cid="wvoby4lr" className="w-3 h-3" />
                    {t.filter.reset}
                  </button>
                </div>
                <div className="space-y-2" {...c}>
                  <label htmlFor="search-input" className={groupLabel} {...c}>
                    {t.filter.search}
                  </label>
                  <input
                    type="text"
                    id="search-input"
                    value={f.q}
                    onChange={(e) => setF((x) => ({ ...x, q: e.target.value }))}
                    placeholder={t.filter.searchPlaceholder}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080] transition-all font-['Prompt']"
                    {...c}
                  />
                </div>
                {(categories.length > 0 || hasUncategorized) && (
                  <fieldset className="space-y-2" {...c}>
                    <legend className={`${groupLabel} mb-2`} {...c}>
                      {t.filter.category}
                    </legend>
                    {radios("category", [
                      ...categories.map((x) => ({ value: x.id, label: x.name })),
                      ...(hasUncategorized ? [{ value: "none", label: t.labels.noCategory }] : []),
                    ])}
                  </fieldset>
                )}
                {brands.length > 0 && (
                  <fieldset className="space-y-2" {...c}>
                    <legend className={`${groupLabel} mb-2`} {...c}>
                      {t.filter.brand}
                    </legend>
                    {radios("brand", brands.map((b) => ({ value: b, label: b })))}
                  </fieldset>
                )}
                {conditions.length > 0 && (
                  <fieldset className="space-y-2" {...c}>
                    <legend className={`${groupLabel} mb-2`} {...c}>
                      {t.filter.condition}
                    </legend>
                    {radios("condition", conditions.map((x) => ({ value: x, label: conditionLabel[x] })))}
                  </fieldset>
                )}
              </div>
            </div>

            <div className="lg:col-span-9 space-y-6" {...c}>
              <div className="flex items-center justify-between border-b border-slate-200 pb-4" {...c}>
                <span className="text-xs text-slate-400 font-bold uppercase tracking-wider flex items-center gap-2 font-['Prompt']" aria-live="polite" {...c}>
                  <Lucide name="grid-3x3" cid="wvoby4lr" className="w-4 h-4 text-slate-400" />
                  <span id="results-count" {...c}>
                    {shown.length}
                  </span>{" "}
                  {t.filter.found}
                </span>
              </div>
              {shown.length > 0 ? (
                <div id="products-grid" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6" {...c}>
                  {shown.map((p) => (
                    <ProductCard key={p.id} p={p} t={t} href={`${base}/${p.slug}`} onOpen={() => show(p)} />
                  ))}
                </div>
              ) : (
                <div id="empty-state" className="py-16 text-center space-y-4 font-['Prompt']" {...c}>
                  <p className="text-lg text-slate-500" {...c}>
                    {t.filter.empty}
                  </p>
                  <button
                    type="button"
                    onClick={() => setF(start)}
                    className="px-5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:border-[#008080] hover:text-[#008080] transition-all"
                    {...c}
                  >
                    {t.filter.reset}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <dialog
        ref={dialog}
        id="product-dialog"
        aria-labelledby="dialog-title"
        onClose={() => setOpen(null)}
        onClick={(e) => e.target === e.currentTarget && close()}
        className="product-dialog m-auto w-[min(1100px,calc(100%_-_2rem))] max-h-[90vh] overflow-y-auto rounded-3xl p-0 bg-white text-slate-800 shadow-2xl backdrop:bg-slate-950/70 backdrop:backdrop-blur-sm"
        {...c}
      >
        {open && (
          <>
            <button
              type="button"
              onClick={close}
              className="sticky top-4 ml-auto mr-4 z-30 flex w-11 h-11 items-center justify-center rounded-full bg-white/90 border border-slate-200 shadow-lg text-slate-600 hover:text-[#008080]"
              aria-label={t.dialog.close}
              {...c}
            >
              <Lucide name="x" cid="wvoby4lr" className="w-5 h-5" />
            </button>
            <ProductInfo key={open.id} p={open} t={t} locale={locale} contactHref={contactHref} pageHref={`${base}/${open.slug}`} inDialog />
          </>
        )}
      </dialog>
    </>
  );
}
