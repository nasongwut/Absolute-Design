"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PublicProduct } from "@/lib/site/products";
import type { ProductAvailability, ProductCondition } from "@/lib/products";
import { Lucide } from "./icons";

// รายการสินค้า + ตัวกรอง (ค้นหา/หมวด/แบรนด์/สภาพ) + หน้าต่างรายละเอียด (ตามต้นแบบ products-*.html)
const c = { "data-astro-cid-wvoby4lr": "" };
const FALLBACK = "/site/img/products-b3d668c165.png";
const STORE_KEY = "absolute-product-browse";

type Texts = {
  filter: { title: string; reset: string; search: string; searchPlaceholder: string; category: string; brand: string; condition: string; all: string; found: string; empty: string };
  labels: { newCondition: string; usedCondition: string; inStock: string; enquire: string; outOfStock: string; noCategory: string };
  card: { details: string };
  dialog: {
    close: string; photo: string; quantity: string; unit: string; quantityUnknown: string; partNo: string; condition: string;
    warranty: string; warrantyMonths: string; price: string; currency: string; priceUnknown: string; year: string; terms: string; contact: string;
  };
};

type Filters = { q: string; category: string; brand: string; condition: string };
const EMPTY: Filters = { q: "", category: "all", brand: "all", condition: "all" };

const radioLabel = "flex items-center gap-2.5 text-sm text-slate-600 hover:text-[#008080] cursor-pointer select-none";
const groupLabel = "text-xs font-semibold text-slate-500 tracking-wider uppercase font-['Prompt']";

function Img({ src, alt, className }: { src: string; alt: string; className: string }) {
  const [broken, setBroken] = useState(!src);
  if (broken)
    return (
      <div className="absolute inset-0 bg-gradient-to-br from-slate-100 via-white to-[#008080]/10 flex items-center justify-center" {...c}>
        {/* eslint-disable-next-line @next/next/no-img-element -- โลโก้แทนรูปที่โหลดไม่ได้ */}
        <img src={FALLBACK} alt="" className="w-24 h-24 object-contain opacity-35" {...c} />
      </div>
    );
  // eslint-disable-next-line @next/next/no-img-element -- รูปสินค้าจากหลังบ้าน ขนาดต่าง ๆ กัน
  return <img src={src} alt={alt} loading="lazy" className={className} onError={() => setBroken(true)} {...c} />;
}

export default function ProductsBrowser({
  products,
  categories,
  hasUncategorized,
  brands,
  conditions,
  t,
  locale,
  contactHref,
}: {
  products: PublicProduct[];
  categories: { id: string; name: string }[];
  hasUncategorized: boolean;
  brands: string[];
  conditions: ProductCondition[];
  t: Texts;
  locale: string;
  contactHref: string;
}) {
  const [f, setF] = useState<Filters>(EMPTY);
  const [open, setOpen] = useState<PublicProduct | null>(null);
  const [photo, setPhoto] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);

  const conditionLabel: Record<ProductCondition, string> = { new: t.labels.newCondition, used: t.labels.usedCondition };
  const availabilityLabel: Record<ProductAvailability, string> = {
    in_stock: t.labels.inStock,
    enquire: t.labels.enquire,
    out_of_stock: t.labels.outOfStock,
  };
  const catName = (p: PublicProduct) => p.categoryName || t.labels.noCategory;
  const num = new Intl.NumberFormat(locale === "th" ? "th-TH" : "en-US");

  // จำตัวกรองไว้เมื่อกลับมาหน้านี้ (เหมือนต้นแบบ)
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORE_KEY) || "null");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- ค่าที่จำไว้มีเฉพาะฝั่งเบราว์เซอร์
      if (saved && typeof saved === "object") setF({ ...EMPTY, ...saved });
    } catch {}
  }, []);
  useEffect(() => {
    try {
      sessionStorage.setItem(STORE_KEY, JSON.stringify(f));
    } catch {}
  }, [f]);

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
    setPhoto(0);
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

  const images = open ? [open.image, ...open.gallery].filter((src, i, all) => src && all.indexOf(src) === i) : [];
  const warranty = open?.warrantyMonths
    ? open.warrantyProvider
      ? t.dialog.warrantyMonths.replace("{n}", String(open.warrantyMonths)).replace("{by}", open.warrantyProvider)
      : t.dialog.warrantyMonths.replace("{n}", String(open.warrantyMonths)).replace(/\s*\S*\s*\{by\}.*$/, "")
    : "—";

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
                    onClick={() => setF(EMPTY)}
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
                    <div
                      key={p.id}
                      className="product-card group relative rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col justify-between hover:border-[#008080]/30 hover:shadow-xl cursor-pointer transition-all duration-300"
                      tabIndex={0}
                      role="button"
                      aria-label={`${t.card.details}: ${p.title}`}
                      onClick={() => show(p)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          show(p);
                        }
                      }}
                      {...c}
                    >
                      <div {...c}>
                        <div className="relative aspect-video w-full bg-slate-100 overflow-hidden" {...c}>
                          <Img
                            src={p.image}
                            alt={p.title}
                            className="product-image w-full h-full object-contain bg-white p-3 transition-transform duration-700 group-hover:scale-105"
                          />
                          <span
                            className="absolute top-3 left-3 text-[10px] uppercase font-bold tracking-widest px-2.5 py-1 rounded-full bg-[#008080]/10 text-[#008080] border border-[#008080]/20 backdrop-blur-md font-['Prompt']"
                            {...c}
                          >
                            {availabilityLabel[p.availability]}
                          </span>
                        </div>
                        <div className="p-5 space-y-3.5" {...c}>
                          <div className="flex items-center gap-2 text-[10px] font-black tracking-widest text-[#008080] uppercase font-['Prompt']" {...c}>
                            {p.brand && (
                              <>
                                <span {...c}>{p.brand}</span>
                                <span {...c}>•</span>
                              </>
                            )}
                            <span {...c}>{catName(p)}</span>
                          </div>
                          <h3 className="text-md font-bold text-slate-900 group-hover:text-[#008080] transition-colors leading-snug font-['Prompt']" {...c}>
                            {p.title}
                          </h3>
                        </div>
                      </div>
                      <div className="p-5 pt-0 border-t border-slate-100 mt-auto flex items-center justify-between text-[11px] text-slate-450 font-bold font-['Prompt']" {...c}>
                        <span {...c}>Part No.: {p.partNo}</span>
                        <span className="inline-flex items-center gap-1 text-[#008080]" {...c}>
                          {t.card.details} <Lucide name="arrow-up-right" cid="wvoby4lr" className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div id="empty-state" className="py-16 text-center space-y-4 font-['Prompt']" {...c}>
                  <p className="text-lg text-slate-500" {...c}>
                    {t.filter.empty}
                  </p>
                  <button
                    type="button"
                    onClick={() => setF(EMPTY)}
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
            <div className="grid md:grid-cols-2 gap-0 -mt-11" {...c}>
              <div className="bg-gradient-to-br from-slate-50 to-[#008080]/5 p-6 sm:p-10 min-h-[360px] flex flex-col justify-center" {...c}>
                <div className="relative aspect-square rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-sm" {...c}>
                  <Img key={images[photo] ?? "none"} src={images[photo] ?? ""} alt={open.title} className="w-full h-full object-contain p-5" />
                </div>
                {images.length > 1 && (
                  <div id="dialog-gallery" className="grid grid-cols-5 gap-2 mt-4" {...c}>
                    {images.map((src, i) => (
                      <button
                        key={src}
                        type="button"
                        aria-label={`${t.dialog.photo} ${i + 1}`}
                        aria-pressed={i === photo}
                        onClick={() => setPhoto(i)}
                        className={`aspect-square rounded-xl border bg-white overflow-hidden hover:border-[#008080] transition-colors ${i === photo ? "border-[#008080]" : "border-slate-200"}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- รูปย่อ */}
                        <img src={src} alt="" className="w-full h-full object-contain p-1" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="p-7 sm:p-10 flex flex-col justify-center font-['Prompt']" {...c}>
                <div className="flex flex-wrap gap-2 mb-5" {...c}>
                  <span className="rounded-full bg-emerald-50 text-emerald-700 px-3 py-1 text-xs font-bold" {...c}>
                    {availabilityLabel[open.availability]}
                  </span>
                  <span className="rounded-full bg-slate-100 text-slate-600 px-3 py-1 text-xs font-bold" {...c}>
                    {conditionLabel[open.condition]}
                  </span>
                </div>
                {open.brand && (
                  <p className="text-xs font-black tracking-[.2em] text-[#008080] uppercase mb-3" {...c}>
                    {open.brand}
                  </p>
                )}
                <h2 id="dialog-title" className="text-2xl sm:text-3xl font-black text-slate-900 leading-tight mb-5" {...c}>
                  {open.title}
                </h2>
                {open.description && (
                  <p className="text-slate-600 leading-relaxed mb-7 whitespace-pre-line" {...c}>
                    {open.description}
                  </p>
                )}
                <dl className="grid grid-cols-2 gap-4 border-y border-slate-200 py-5 mb-7 text-sm" {...c}>
                  <div {...c}>
                    <dt className="text-slate-400 text-xs mb-1" {...c}>{t.dialog.quantity}</dt>
                    <dd className="font-bold" {...c}>
                      {open.quantity !== null ? `${num.format(open.quantity)} ${t.dialog.unit}` : t.dialog.quantityUnknown}
                    </dd>
                  </div>
                  <div {...c}>
                    <dt className="text-slate-400 text-xs mb-1" {...c}>{t.dialog.partNo}</dt>
                    <dd className="font-bold break-all" {...c}>{open.partNo}</dd>
                  </div>
                  <div {...c}>
                    <dt className="text-slate-400 text-xs mb-1" {...c}>{t.dialog.condition}</dt>
                    <dd className="font-bold" {...c}>{open.conditionDetail || conditionLabel[open.condition]}</dd>
                  </div>
                  <div {...c}>
                    <dt className="text-slate-400 text-xs mb-1" {...c}>{t.dialog.warranty}</dt>
                    <dd className="font-bold" {...c}>{warranty}</dd>
                  </div>
                  <div className="col-span-2" {...c}>
                    <dt className="text-slate-400 text-xs mb-1" {...c}>{t.dialog.price}</dt>
                    <dd className="text-2xl font-bold text-[#008080]" {...c}>
                      {open.price !== null ? `${num.format(open.price)} ${t.dialog.currency}` : t.dialog.priceUnknown}
                    </dd>
                    {open.priceNote && (
                      <p className="text-sm text-slate-500 mt-1" {...c}>
                        {open.priceNote}
                      </p>
                    )}
                  </div>
                  {open.manufactureYear && (
                    <div {...c}>
                      <dt className="text-slate-400 text-xs mb-1" {...c}>{t.dialog.year}</dt>
                      <dd className="font-bold" {...c}>{open.manufactureYear}</dd>
                    </div>
                  )}
                </dl>
                {open.warrantyTerms.trim() && (
                  <div className="mb-7" {...c}>
                    <h3 className="font-bold text-slate-900 mb-2" {...c}>
                      {t.dialog.terms}
                    </h3>
                    <p className="text-sm text-slate-600 whitespace-pre-line leading-relaxed" {...c}>
                      {open.warrantyTerms}
                    </p>
                  </div>
                )}
                <Link
                  href={`${contactHref}?product=${encodeURIComponent(open.partNo)}`}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#008080] px-6 py-3.5 text-white font-bold hover:bg-[#006d6d] transition-colors"
                  {...c}
                >
                  <Lucide name="phone" cid="wvoby4lr" className="w-4 h-4" /> {t.dialog.contact}
                </Link>
              </div>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
