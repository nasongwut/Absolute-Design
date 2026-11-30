"use client";

import Link from "next/link";
import { useState } from "react";
import type { PublicProduct } from "@/lib/site/products";
import type { ProductAvailability, ProductCondition } from "@/lib/products";
import { Lucide } from "./icons";

// รายละเอียดสินค้า: ใช้ทั้งในหน้าต่างรายละเอียด (หน้ารวมสินค้า) และหน้าสินค้าแต่ละชิ้น /products/<slug>
const c = { "data-astro-cid-wvoby4lr": "" };
export const PRODUCT_FALLBACK = "/site/img/products-b3d668c165.png";

export type ProductTexts = {
  filter: { title: string; reset: string; search: string; searchPlaceholder: string; category: string; brand: string; condition: string; all: string; found: string; empty: string };
  labels: { newCondition: string; usedCondition: string; inStock: string; enquire: string; outOfStock: string; noCategory: string };
  card: { details: string };
  dialog: {
    close: string; photo: string; quantity: string; unit: string; quantityUnknown: string; partNo: string; condition: string;
    warranty: string; warrantyMonths: string; price: string; currency: string; priceUnknown: string; year: string; terms: string; contact: string;
    openPage: string;
  };
};

export const conditionLabels = (t: ProductTexts): Record<ProductCondition, string> => ({ new: t.labels.newCondition, used: t.labels.usedCondition });
export const availabilityLabels = (t: ProductTexts): Record<ProductAvailability, string> => ({
  in_stock: t.labels.inStock,
  enquire: t.labels.enquire,
  out_of_stock: t.labels.outOfStock,
});

// รูปสินค้า (โหลดไม่ได้ → แสดงโลโก้จาง ๆ แทน)
export function ProductImg({ src, alt, className }: { src: string; alt: string; className: string }) {
  const [broken, setBroken] = useState(!src);
  if (broken)
    return (
      <div className="absolute inset-0 bg-gradient-to-br from-slate-100 via-white to-[#008080]/10 flex items-center justify-center" {...c}>
        {/* eslint-disable-next-line @next/next/no-img-element -- โลโก้แทนรูปที่โหลดไม่ได้ */}
        <img src={PRODUCT_FALLBACK} alt="" className="w-24 h-24 object-contain opacity-35" {...c} />
      </div>
    );
  // eslint-disable-next-line @next/next/no-img-element -- รูปสินค้าจากหลังบ้าน ขนาดต่าง ๆ กัน
  return <img src={src} alt={alt} loading="lazy" className={className} onError={() => setBroken(true)} {...c} />;
}

export default function ProductInfo({
  p,
  t,
  locale,
  contactHref,
  pageHref,
  inDialog = false,
}: {
  p: PublicProduct;
  t: ProductTexts;
  locale: string;
  contactHref: string;
  pageHref?: string; // มี = แสดงลิงก์ "เปิดหน้าสินค้า"
  inDialog?: boolean;
}) {
  const [photo, setPhoto] = useState(0);
  const conditionLabel = conditionLabels(t);
  const availabilityLabel = availabilityLabels(t);
  const num = new Intl.NumberFormat(locale === "th" ? "th-TH" : "en-US");
  const images = [p.image, ...p.gallery].filter((src, i, all) => src && all.indexOf(src) === i);
  const warranty = p.warrantyMonths
    ? p.warrantyProvider
      ? t.dialog.warrantyMonths.replace("{n}", String(p.warrantyMonths)).replace("{by}", p.warrantyProvider)
      : t.dialog.warrantyMonths.replace("{n}", String(p.warrantyMonths)).replace(/\s*\S*\s*\{by\}.*$/, "")
    : "—";
  const Heading = inDialog ? "h2" : "h1";

  return (
    <div className={`grid md:grid-cols-2 gap-0 ${inDialog ? "-mt-11" : "rounded-3xl border border-slate-200 bg-white overflow-hidden shadow-sm"}`} {...c}>
      <div className="bg-gradient-to-br from-slate-50 to-[#008080]/5 p-6 sm:p-10 min-h-[360px] flex flex-col justify-center" {...c}>
        <div className="relative aspect-square rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-sm" {...c}>
          <ProductImg key={images[photo] ?? "none"} src={images[photo] ?? ""} alt={p.title} className="w-full h-full object-contain p-5" />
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
            {availabilityLabel[p.availability]}
          </span>
          <span className="rounded-full bg-slate-100 text-slate-600 px-3 py-1 text-xs font-bold" {...c}>
            {conditionLabel[p.condition]}
          </span>
        </div>
        {p.brand && (
          <p className="text-xs font-black tracking-[.2em] text-[#008080] uppercase mb-3" {...c}>
            {p.brand}
          </p>
        )}
        <Heading id={inDialog ? "dialog-title" : undefined} className="text-2xl sm:text-3xl font-black text-slate-900 leading-tight mb-5" {...c}>
          {p.title}
        </Heading>
        {p.description && (
          <p className="text-slate-600 leading-relaxed mb-7 whitespace-pre-line" {...c}>
            {p.description}
          </p>
        )}
        <dl className="grid grid-cols-2 gap-4 border-y border-slate-200 py-5 mb-7 text-sm" {...c}>
          <div {...c}>
            <dt className="text-slate-400 text-xs mb-1" {...c}>{t.dialog.quantity}</dt>
            <dd className="font-bold" {...c}>
              {p.quantity !== null ? `${num.format(p.quantity)} ${t.dialog.unit}` : t.dialog.quantityUnknown}
            </dd>
          </div>
          <div {...c}>
            <dt className="text-slate-400 text-xs mb-1" {...c}>{t.dialog.partNo}</dt>
            <dd className="font-bold break-all" {...c}>{p.partNo}</dd>
          </div>
          <div {...c}>
            <dt className="text-slate-400 text-xs mb-1" {...c}>{t.dialog.condition}</dt>
            <dd className="font-bold" {...c}>{p.conditionDetail || conditionLabel[p.condition]}</dd>
          </div>
          <div {...c}>
            <dt className="text-slate-400 text-xs mb-1" {...c}>{t.dialog.warranty}</dt>
            <dd className="font-bold" {...c}>{warranty}</dd>
          </div>
          <div className="col-span-2" {...c}>
            <dt className="text-slate-400 text-xs mb-1" {...c}>{t.dialog.price}</dt>
            <dd className="text-2xl font-bold text-[#008080]" {...c}>
              {p.price !== null ? `${num.format(p.price)} ${t.dialog.currency}` : t.dialog.priceUnknown}
            </dd>
            {p.priceNote && (
              <p className="text-sm text-slate-500 mt-1" {...c}>
                {p.priceNote}
              </p>
            )}
          </div>
          {p.manufactureYear && (
            <div {...c}>
              <dt className="text-slate-400 text-xs mb-1" {...c}>{t.dialog.year}</dt>
              <dd className="font-bold" {...c}>{p.manufactureYear}</dd>
            </div>
          )}
        </dl>
        {p.warrantyTerms.trim() && (
          <div className="mb-7" {...c}>
            <h3 className="font-bold text-slate-900 mb-2" {...c}>
              {t.dialog.terms}
            </h3>
            <p className="text-sm text-slate-600 whitespace-pre-line leading-relaxed" {...c}>
              {p.warrantyTerms}
            </p>
          </div>
        )}
        <Link
          href={`${contactHref}?product=${encodeURIComponent(p.partNo)}`}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#008080] px-6 py-3.5 text-white font-bold hover:bg-[#006d6d] transition-colors"
          {...c}
        >
          <Lucide name="phone" cid="wvoby4lr" className="w-4 h-4" /> {t.dialog.contact}
        </Link>
        {pageHref && (
          <Link href={pageHref} className="mt-4 text-center text-sm font-bold text-[#008080] hover:underline" {...c}>
            {t.dialog.openPage}
          </Link>
        )}
      </div>
    </div>
  );
}
