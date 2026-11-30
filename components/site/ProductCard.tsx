"use client";

import type { PublicProduct } from "@/lib/site/products";
import { ProductImg, availabilityLabels, type ProductTexts } from "./ProductInfo";
import { Lucide } from "./icons";

// การ์ดสินค้า (หน้ารวมสินค้า + สินค้าอื่นในหมวดเดียวกัน) ลิงก์ไปหน้าสินค้า /products/<slug>
const c = { "data-astro-cid-wvoby4lr": "" };

export function ProductCard({ p, t, href, onOpen }: { p: PublicProduct; t: ProductTexts; href: string; onOpen?: () => void }) {
  const availabilityLabel = availabilityLabels(t);
  const catName = p.categoryName || t.labels.noCategory;
  return (
    <a
      href={href}
      className="product-card group relative rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col justify-between hover:border-[#008080]/30 hover:shadow-xl cursor-pointer transition-all duration-300"
      aria-label={`${t.card.details}: ${p.title}`}
      onClick={(e) => {
        // คลิกปกติ = เปิดหน้าต่างรายละเอียด (ถ้ามี), กด Ctrl/⌘ หรือคลิกกลาง = เปิดหน้าสินค้าในแท็บใหม่
        if (!onOpen || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        onOpen();
      }}
      {...c}
    >
      <div {...c}>
        <div className="relative aspect-video w-full bg-slate-100 overflow-hidden" {...c}>
          <ProductImg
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
            <span {...c}>{catName}</span>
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
    </a>
  );
}
