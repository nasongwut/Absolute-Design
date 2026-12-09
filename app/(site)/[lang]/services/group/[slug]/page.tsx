import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { LOCALES, isLocale } from "@/lib/i18n";
import { getSitePage } from "@/lib/cms/store";
import { href } from "@/lib/site/dictionary";
import { listServices, serviceSlugs } from "@/lib/site/services";
import { cleanSlug, serviceGroupExists } from "@/lib/site/slug-guard";
import { ServiceCards, ServiceGroupChips } from "@/components/site/ServiceCards";
import SiteMain from "@/components/site/SiteMain";

// กลุ่มบริการ /services/group/<slug> (slug แก้ได้ที่ หลังบ้าน > บริการ > กลุ่มการให้บริการ)
const c = { "data-astro-cid-vi4kiwfv": "" };
type Props = PageProps<"/[lang]/services/group/[slug]">;

export async function generateStaticParams() {
  const { groups } = await serviceSlugs();
  return LOCALES.flatMap((lang) => (groups.length ? groups : ["_"]).map((slug) => ({ lang, slug })));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params;
  const s = cleanSlug(slug);
  if (!isLocale(lang) || !s) return {};
  const [{ groups }, { seo }] = await Promise.all([listServices(lang), getSitePage("services", lang)]);
  const g = groups.find((x) => x.slug === s);
  if (!g) return {};
  return {
    title: `${g.name} | ${seo.title.split("|").pop()?.trim() ?? ""}`,
    description: g.description || seo.description,
    alternates: { languages: { th: `/th/services/group/${g.slug}`, en: `/en/services/group/${g.slug}` } },
  };
}

// slug ที่เพิ่มหลัง build (ยังไม่มีหน้าที่สร้างไว้ล่วงหน้า) จะถูกสร้างตอนมีคนเปิดครั้งแรก
// ต้องอ่าน params ภายใน <Suspense> ไม่งั้นหน้าใหม่จะได้ 404 จนกว่าจะ build ใหม่
export default function ServiceGroupPage({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <ServiceGroupPageContent params={params} />
    </Suspense>
  );
}

async function ServiceGroupPageContent({ params }: { params: Props["params"] }) {
  const { lang, slug } = await params;
  const s = cleanSlug(slug);
  if (!isLocale(lang) || !s) notFound(); // slug ผิดรูปแบบ → 404 ทันที ไม่แตะฐานข้อมูล
  const t = await getSitePage("services", lang);
  let { services, groups } = await listServices(lang);
  let group = groups.find((g) => g.slug === s);
  if (!group) {
    // ไม่เจอในแคช (เช่น เพิ่งเพิ่ม/เปลี่ยน slug) → ตรวจว่ามีจริงแบบถูก ๆ ก่อน แล้วจึงอ่านจากฐานข้อมูลตรง
    await connection();
    if (!(await serviceGroupExists(s))) notFound();
    ({ services, groups } = await listServices(lang, true));
    group = groups.find((g) => g.slug === s);
  }
  if (!group) notFound();
  const base = href(lang, "services");
  const items = services.filter((s) => s.groupSlug === group.slug);

  return (
    <SiteMain>
      <section className="site-cover relative overflow-hidden bg-slate-50 py-12 sm:py-16" {...c}>
        {t.hero.image && (
          // eslint-disable-next-line @next/next/no-img-element -- ภาพพื้นหลังจาง ๆ
          <img src={t.hero.image} alt="" className="absolute inset-0 w-full h-full object-cover opacity-[0.16]" {...c} />
        )}
        <div className="relative z-10 max-w-5xl mx-auto px-5 sm:px-8 text-center" {...c}>
          <p className="text-sm font-bold text-[#008080] mb-3" {...c}>
            {t.detail.groupTitle}
          </p>
          <h1 className="text-3xl sm:text-5xl font-black text-slate-900 mb-5" {...c}>
            {group.name}
          </h1>
          {group.description && (
            <p className="max-w-3xl mx-auto text-base sm:text-lg text-slate-700" {...c}>
              {group.description}
            </p>
          )}
        </div>
      </section>
      <section className="bg-white py-12 sm:py-16" {...c}>
        <div className="max-w-6xl mx-auto px-5 sm:px-8" {...c}>
          <Link href={base} className="inline-block mb-6 text-sm font-bold text-[#008080] hover:underline" {...c}>
            {t.detail.back}
          </Link>
          <ServiceGroupChips groups={groups} base={base} active={group.slug} allText={t.list.all} />
          {items.length ? (
            <ServiceCards services={items} base={base} details={t.list.details} />
          ) : (
            <p className="py-12 text-center text-slate-500" {...c}>
              {t.list.empty}
            </p>
          )}
        </div>
      </section>
    </SiteMain>
  );
}
