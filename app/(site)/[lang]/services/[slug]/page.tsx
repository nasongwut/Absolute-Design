import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { LOCALES, isLocale } from "@/lib/i18n";
import { getSitePage } from "@/lib/cms/store";
import { href } from "@/lib/site/dictionary";
import { listServices, serviceSlugs } from "@/lib/site/services";
import { serviceCardSlugs } from "@/lib/site/service-cards";
import { cleanSlug, serviceExists } from "@/lib/site/slug-guard";
import ServiceCardPage from "@/components/site/ServiceCardPage";
import { ServiceCards } from "@/components/site/ServiceCards";
import SiteMain from "@/components/site/SiteMain";

// บริการแต่ละรายการ /services/<slug>
// 1) การ์ดบริการหลัก 4 ใบ (หลังบ้าน > เว็บไซต์ > บริการ) ถ้า slug ตรงกัน
// 2) ไม่งั้นเป็นบริการจาก หลังบ้าน > บริการ > รายการบริการ
const c = { "data-astro-cid-vi4kiwfv": "" };
type Props = PageProps<"/[lang]/services/[slug]">;

export async function generateStaticParams() {
  const [{ services }, cards] = await Promise.all([serviceSlugs(), serviceCardSlugs()]);
  const all = [...new Set([...cards, ...services])];
  return LOCALES.flatMap((lang) => (all.length ? all : ["_"]).map((slug) => ({ lang, slug })));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params;
  const key = cleanSlug(slug);
  if (!isLocale(lang) || !key) return {};
  const [{ services }, page, cards] = await Promise.all([listServices(lang), getSitePage("services", lang), serviceCardSlugs()]);
  const { seo } = page;
  const ci = cards.indexOf(key);
  if (ci >= 0) {
    const card = page.scope.cards[ci];
    return {
      title: `${card.title} | ${seo.title.split("|").pop()?.trim() ?? ""}`,
      description: (card.text || seo.description).slice(0, 200),
      alternates: { languages: { th: `/th/services/${cards[ci]}`, en: `/en/services/${cards[ci]}` } },
    };
  }
  const s = services.find((x) => x.slug === key);
  if (!s) return {};
  return {
    title: `${s.name} | ${seo.title.split("|").pop()?.trim() ?? ""}`,
    description: (s.description || seo.description).slice(0, 200),
    alternates: { languages: { th: `/th/services/${s.slug}`, en: `/en/services/${s.slug}` } },
  };
}

// slug ที่เพิ่มหลัง build (ยังไม่มีหน้าที่สร้างไว้ล่วงหน้า) จะถูกสร้างตอนมีคนเปิดครั้งแรก
// ต้องอ่าน params ภายใน <Suspense> ไม่งั้นหน้าใหม่จะได้ 404 จนกว่าจะ build ใหม่
export default function ServicePage({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <ServicePageContent params={params} />
    </Suspense>
  );
}

async function ServicePageContent({ params }: { params: Props["params"] }) {
  const { lang, slug } = await params;
  const key = cleanSlug(slug);
  if (!isLocale(lang) || !key) notFound(); // slug ผิดรูปแบบ → 404 ทันที ไม่แตะฐานข้อมูล
  const cards = await serviceCardSlugs();
  const ci = cards.indexOf(key);
  if (ci >= 0) return <ServiceCardPage lang={lang} index={ci} slugs={cards} />;

  const t = await getSitePage("services", lang);
  let { services } = await listServices(lang);
  let s = services.find((x) => x.slug === key);
  if (!s) {
    // ไม่เจอในแคช (เช่น เพิ่งเพิ่ม/เปลี่ยน slug) → ตรวจว่ามีจริงแบบถูก ๆ ก่อน แล้วจึงอ่านจากฐานข้อมูลตรง
    await connection();
    if (await serviceExists(key)) {
      ({ services } = await listServices(lang, true));
      s = services.find((x) => x.slug === key);
    } else {
      // การ์ดบริการหลัก (อ่านหน้าเว็บ "บริการ" แถวเดียว)
      const fresh = await serviceCardSlugs(true).catch(() => [] as string[]);
      const fi = fresh.indexOf(key);
      if (fi >= 0) return <ServiceCardPage lang={lang} index={fi} slugs={fresh} fresh />;
    }
  }
  if (!s) notFound();
  const d = t.detail;
  const base = href(lang, "services");
  const num = new Intl.NumberFormat(lang === "th" ? "th-TH" : "en-US");
  const h = Math.floor(s.durationMin / 60);
  const m = s.durationMin % 60;
  const duration = [h ? `${h} ${d.hours}` : "", m ? `${m} ${d.minutes}` : ""].filter(Boolean).join(" ");
  const related = s.groupSlug ? services.filter((x) => x.id !== s.id && x.groupSlug === s.groupSlug).slice(0, 3) : [];

  return (
    <SiteMain>
      <section className="bg-slate-50/50 py-10 sm:py-14" {...c}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8" {...c}>
          <nav className="mb-6 flex flex-wrap items-center gap-2 text-sm text-slate-500" aria-label="breadcrumb" {...c}>
            <Link href={base} className="font-bold text-[#008080] hover:underline" {...c}>
              {d.back}
            </Link>
            {s.groupSlug && (
              <>
                <span aria-hidden="true">/</span>
                <Link href={`${base}/group/${s.groupSlug}`} className="hover:text-[#008080] hover:underline" {...c}>
                  {s.groupName}
                </Link>
              </>
            )}
          </nav>
          <article className={`grid gap-0 rounded-3xl border border-slate-200 bg-white overflow-hidden shadow-sm ${s.image ? "md:grid-cols-2" : ""}`} {...c}>
            {s.image && (
              <div className="bg-gradient-to-br from-slate-50 to-[#008080]/5 p-6 sm:p-10 flex items-center" {...c}>
                {/* eslint-disable-next-line @next/next/no-img-element -- รูปบริการจากหลังบ้าน */}
                <img src={s.image} alt={s.name} className="w-full rounded-2xl border border-slate-200 bg-white object-cover" {...c} />
              </div>
            )}
            <div className="p-7 sm:p-10 flex flex-col justify-center" {...c}>
              {s.groupName && (
                <p className="text-xs font-black tracking-[.2em] text-[#008080] uppercase mb-3" {...c}>
                  {s.groupName}
                </p>
              )}
              <h1 className="text-2xl sm:text-4xl font-black text-slate-900 leading-tight mb-5" {...c}>
                {s.name}
              </h1>
              {s.description && (
                <p className="text-slate-600 leading-relaxed mb-7 whitespace-pre-line" {...c}>
                  {s.description}
                </p>
              )}
              <dl className="grid grid-cols-2 gap-4 border-y border-slate-200 py-5 mb-7 text-sm" {...c}>
                <div {...c}>
                  <dt className="text-slate-400 text-xs mb-1" {...c}>{d.code}</dt>
                  <dd className="font-bold" {...c}>{s.code}</dd>
                </div>
                {duration && (
                  <div {...c}>
                    <dt className="text-slate-400 text-xs mb-1" {...c}>{d.duration}</dt>
                    <dd className="font-bold" {...c}>{duration}</dd>
                  </div>
                )}
                <div className="col-span-2" {...c}>
                  <dt className="text-slate-400 text-xs mb-1" {...c}>{d.price}</dt>
                  <dd className="text-2xl font-bold text-[#008080]" {...c}>
                    {d.showPrice === "yes" && s.price > 0 ? `${num.format(s.price)} ${d.currency}` : d.priceUnknown}
                  </dd>
                </div>
              </dl>
              <div className="rounded-2xl bg-[#008080]/5 border border-[#008080]/15 p-5" {...c}>
                <h2 className="font-bold text-slate-900 mb-1" {...c}>{d.contactTitle}</h2>
                <p className="text-sm text-slate-600 mb-4" {...c}>{d.contactText}</p>
                <Link
                  href={`${href(lang, "contact")}?service=${encodeURIComponent(s.code)}`}
                  className="inline-flex items-center justify-center rounded-xl bg-[#008080] px-6 py-3 text-white font-bold hover:bg-[#006d6d] transition-colors"
                  {...c}
                >
                  {d.contactButton}
                </Link>
              </div>
            </div>
          </article>
          {related.length > 0 && (
            <div className="mt-14" {...c}>
              <h2 className="text-xl font-bold text-slate-900 mb-5" {...c}>
                {d.related}
              </h2>
              <ServiceCards services={related} base={base} details={t.list.details} />
            </div>
          )}
        </div>
      </section>
    </SiteMain>
  );
}
