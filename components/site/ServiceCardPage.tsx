import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import { lines } from "@/lib/cms/fields";
import { getSitePage, getSitePageFresh } from "@/lib/cms/store";
import { href } from "@/lib/site/dictionary";
import { Lucide } from "./icons";
import PhotoGallery from "./PhotoGallery";
import SiteMain from "./SiteMain";

// หน้าบริการหลัก /services/<slug> (การ์ดบริการ 4 ใบ): ข้อความ/รูปแก้ได้ที่หลังบ้าน > เว็บไซต์ > บริการ > การ์ดบริการ
const c = { "data-astro-cid-vi4kiwfv": "" };

export default async function ServiceCardPage({ lang, index, slugs, fresh = false }: { lang: Locale; index: number; slugs: string[]; fresh?: boolean }) {
  const t = fresh ? await getSitePageFresh("services", lang) : await getSitePage("services", lang);
  const card = t.scope.cards[index];
  const d = t.detail;
  const base = href(lang, "services");
  const bullets = lines(card.bullets);
  const paragraphs = card.detail.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const others = t.scope.cards.map((x, i) => ({ ...x, slug: slugs[i] })).filter((_, i) => i !== index);

  return (
    <SiteMain>
      <section className="site-cover relative overflow-hidden bg-slate-50 py-12 sm:py-16" {...c}>
        {t.hero.image && (
          // eslint-disable-next-line @next/next/no-img-element -- ภาพพื้นหลังจาง ๆ
          <img src={t.hero.image} alt="" className="absolute inset-0 w-full h-full object-cover opacity-[0.16]" {...c} />
        )}
        <div className="relative z-10 max-w-5xl mx-auto px-5 sm:px-8 text-center" {...c}>
          <span
            className="mb-5 inline-flex rounded-2xl bg-[#008080] text-white items-center justify-center shadow-md"
            style={{ width: 56, height: 56 }}
            aria-hidden="true"
            {...c}
          >
            <Lucide name={card.icon} cid="vi4kiwfv" className="w-7 h-7" />
          </span>
          <h1 className="text-3xl sm:text-5xl font-black text-slate-900 mb-5 leading-tight" {...c}>
            {card.title}
          </h1>
          {card.text && (
            <p className="service-intro max-w-3xl mx-auto text-base sm:text-lg text-slate-700" {...c}>
              {card.text}
            </p>
          )}
        </div>
      </section>

      <section className="bg-white py-12 sm:py-16" {...c}>
        <div className="max-w-6xl mx-auto px-5 sm:px-8" {...c}>
          <Link href={base} className="inline-block mb-8 text-sm font-bold text-[#008080] hover:underline" {...c}>
            {d.back}
          </Link>
          <div className={`grid gap-8 lg:gap-12 ${card.photos.some((p) => p.src) ? "lg:grid-cols-2" : ""}`} {...c}>
            {card.photos.some((p) => p.src) && (
              <div className="service-card" {...c}>
                <PhotoGallery photos={card.photos} nextLabel={t.scope.nextPhoto} />
              </div>
            )}
            <div {...c}>
              {bullets.length > 0 && (
                <>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mb-4" {...c}>
                    {d.scopeTitle}
                  </h2>
                  <ul className="space-y-3 mb-8" {...c}>
                    {bullets.map((b, i) => (
                      <li key={i} className="flex gap-3 text-slate-700 leading-relaxed" {...c}>
                        <span className="mt-1 shrink-0 w-5 h-5 rounded-full bg-[#008080]/10 text-[#008080] text-xs font-bold flex items-center justify-center" aria-hidden="true" {...c}>
                          ✓
                        </span>
                        <span {...c}>{b}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {paragraphs.map((p, i) => (
                <p key={i} className="text-slate-700 leading-loose mb-5 whitespace-pre-line" {...c}>
                  {p}
                </p>
              ))}
              <div className="rounded-2xl bg-[#008080]/5 border border-[#008080]/15 p-6" {...c}>
                <h2 className="font-bold text-slate-900 mb-1" {...c}>
                  {d.contactTitle}
                </h2>
                <p className="text-sm text-slate-600 mb-4" {...c}>
                  {d.contactText}
                </p>
                <Link
                  href={`${href(lang, "contact")}?service=${encodeURIComponent(card.title)}`}
                  className="inline-flex items-center justify-center rounded-xl bg-[#008080] px-6 py-3 text-white font-bold hover:bg-[#006d6d] transition-colors"
                  {...c}
                >
                  {d.contactButton}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {others.length > 0 && (
        <section className="bg-slate-50/60 py-12 sm:py-16" {...c}>
          <div className="max-w-6xl mx-auto px-5 sm:px-8" {...c}>
            <h2 className="text-2xl font-bold text-slate-900 text-center mb-8" {...c}>
              {d.others}
            </h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5" {...c}>
              {others.map((o) => (
                <Link
                  key={o.slug}
                  href={`${base}/${o.slug}`}
                  className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-6 hover:border-[#008080]/40 hover:shadow-lg transition-all"
                  {...c}
                >
                  <div className="w-11 h-11 rounded-xl bg-[#008080]/10 text-[#008080] flex items-center justify-center mb-4" {...c}>
                    <Lucide name={o.icon} cid="vi4kiwfv" className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 group-hover:text-[#008080] mb-2" {...c}>
                    {o.title}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed line-clamp-3 mb-4" {...c}>
                    {o.text}
                  </p>
                  <span className="mt-auto text-sm font-bold text-[#008080]" {...c}>
                    {t.scope.details}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
    </SiteMain>
  );
}
