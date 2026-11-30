import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n";
import { lines } from "@/lib/cms/fields";
import { getSitePage } from "@/lib/cms/store";
import { listServices } from "@/lib/site/services";
import { serviceCardSlugs } from "@/lib/site/service-cards";
import { ServiceCards, ServiceGroupChips } from "@/components/site/ServiceCards";
import { href } from "@/lib/site/dictionary";
import { Lucide } from "@/components/site/icons";
import PhotoGallery from "@/components/site/PhotoGallery";
import SiteMain from "@/components/site/SiteMain";

// บริการ: ข้อความ/รูปแก้ได้ที่หลังบ้าน > เว็บไซต์ > บริการ
const c = { "data-astro-cid-vi4kiwfv": "" };

export async function generateMetadata({ params }: PageProps<"/[lang]/services">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const { seo } = await getSitePage("services", lang);
  return { title: seo.title, description: seo.description, alternates: { languages: { th: "/th/services", en: "/en/services" } } };
}

export default async function ServicesPage({ params }: PageProps<"/[lang]/services">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [t, list, cardSlugs] = await Promise.all([getSitePage("services", lang), listServices(lang), serviceCardSlugs()]);
  const base = href(lang, "services");
  const intro = lines(t.hero.intro);

  return (
    <SiteMain>
      <section className="site-cover relative overflow-hidden bg-slate-50 py-12 sm:py-16" {...c}>
        {t.hero.image && (
          // eslint-disable-next-line @next/next/no-img-element -- ภาพพื้นหลังจาง ๆ
          <img src={t.hero.image} alt="" className="absolute inset-0 w-full h-full object-cover opacity-[0.16]" {...c} />
        )}
        <div className="relative z-10 max-w-5xl mx-auto px-5 sm:px-8 text-center" {...c}>
          <h1 className="text-3xl sm:text-5xl font-black text-slate-900 mb-5" {...c}>
            {t.hero.title}
          </h1>
          <h2 className="service-headline text-xl sm:text-3xl font-bold text-slate-900 mb-4" {...c}>
            {t.hero.headline.split(/\*([^*]+)\*/).map((part, i) =>
              i % 2 ? (
                <span key={i} className="cnc" {...c}>
                  {part}
                </span>
              ) : (
                part
              )
            )}
          </h2>
          <p className="service-intro max-w-3xl mx-auto text-base sm:text-lg text-slate-700" {...c}>
            {intro.length > 1
              ? intro.map((line, i) => (
                  <span key={i}>
                    {i > 0 && " "}
                    <span {...c}>{line}</span>
                  </span>
                ))
              : intro[0]}
          </p>
        </div>
      </section>

      <section className="bg-white py-12 sm:py-16" {...c}>
        <div className="max-w-6xl mx-auto px-5 sm:px-8" {...c}>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 text-center mb-8" {...c}>
            {t.scope.title}
          </h2>
          <div className="grid md:grid-cols-2 items-stretch gap-5 sm:gap-6" {...c}>
            {t.scope.cards.map((card, i) => (
              <article key={i} className="service-card flex flex-col rounded-2xl border border-slate-200 bg-slate-50/50 p-5 sm:p-7" {...c}>
                <div className="flex items-start gap-4 mb-4" {...c}>
                  <div className="shrink-0 w-11 h-11 rounded-xl bg-[#008080]/10 text-[#008080] flex items-center justify-center" {...c}>
                    <Lucide name={card.icon} cid="vi4kiwfv" className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg sm:text-xl font-bold text-slate-900" {...c}>
                    <Link href={`${base}/${cardSlugs[i]}`} className="hover:text-[#008080] transition-colors" {...c}>
                      {card.title}
                    </Link>
                  </h3>
                </div>
                <PhotoGallery photos={card.photos} nextLabel={t.scope.nextPhoto} />
                <p className="text-slate-600 mb-4" {...c}>
                  {card.text}
                </p>
                {lines(card.bullets).length > 0 && (
                  <ul className="list-disc pl-5 space-y-2 text-sm sm:text-base text-slate-600 marker:text-[#008080]" {...c}>
                    {lines(card.bullets).map((b, j) => (
                      <li key={j} {...c}>
                        {b}
                      </li>
                    ))}
                  </ul>
                )}
                {t.scope.details && (
                  <Link
                    href={`${base}/${cardSlugs[i]}`}
                    className="mt-auto pt-5 inline-flex items-center gap-1 text-sm font-bold text-[#008080] hover:underline"
                    {...c}
                  >
                    {t.scope.details}
                  </Link>
                )}
              </article>
            ))}
          </div>
        </div>
      </section>

      {t.list.show === "yes" && list.services.length > 0 && (
        <section className="bg-slate-50/60 py-12 sm:py-16" id="service-list" {...c}>
          <div className="max-w-6xl mx-auto px-5 sm:px-8" {...c}>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 text-center mb-3" {...c}>
              {t.list.title}
            </h2>
            {t.list.text && (
              <p className="text-slate-600 text-center mb-7" {...c}>
                {t.list.text}
              </p>
            )}
            <ServiceGroupChips groups={list.groups} base={base} allText={t.list.all} />
            <ServiceCards services={list.services} base={base} details={t.list.details} />
          </div>
        </section>
      )}

      <section className="onsite-section" {...c}>
        <div className="onsite-layout" {...c}>
          <div {...c}>
            <h2 {...c}>{t.onsite.title}</h2>
            <p {...c}>{t.onsite.text}</p>
            <Link href={href(lang, "contact")} {...c}>
              {t.onsite.link}
            </Link>
          </div>
          <div className="onsite-photo-pair" {...c}>
            {t.onsite.photos
              .filter((p) => p.src)
              .map((p, i) => (
                <figure key={i} {...c}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- รูปจากหลังบ้าน */}
                  <img src={p.src} alt={p.caption} loading="lazy" {...c} />
                  {p.caption && <figcaption {...c}>{p.caption}</figcaption>}
                </figure>
              ))}
          </div>
        </div>
      </section>

      <section className="bg-white py-12 sm:py-16" {...c}>
        <div className="max-w-3xl mx-auto px-5 text-center" {...c}>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mb-4" {...c}>
            {t.cta.title}
          </h2>
          <p className="contact-guidance text-slate-600 mb-7" {...c}>
            {t.cta.text}
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-3" {...c}>
            <Link href={href(lang, "contact")} className="bg-[#008080] text-white rounded-xl px-6 py-3 font-bold" {...c}>
              {t.cta.primary}
            </Link>
            <Link href={href(lang, "portfolio")} className="bg-white border border-slate-300 text-slate-800 rounded-xl px-6 py-3 font-bold" {...c}>
              {t.cta.secondary}
            </Link>
          </div>
        </div>
      </section>
    </SiteMain>
  );
}
