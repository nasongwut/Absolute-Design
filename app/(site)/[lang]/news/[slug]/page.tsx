import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { LOCALES, isLocale } from "@/lib/i18n";
import { getSitePage } from "@/lib/cms/store";
import { href } from "@/lib/site/dictionary";
import { listNews, newsSlugs } from "@/lib/site/news";
import { articleExists, cleanSlug } from "@/lib/site/slug-guard";
import { ArticleCards, formatDate } from "@/components/site/NewsView";
import SiteMain from "@/components/site/SiteMain";

// บทความ /news/<slug> (slug แก้ได้ที่ หลังบ้าน > เนื้อหา > แก้ไขเนื้อหา)
const c = { "data-astro-cid-53auzzrf": "" };
type Props = PageProps<"/[lang]/news/[slug]">;

export async function generateStaticParams() {
  const { articles } = await newsSlugs();
  return LOCALES.flatMap((lang) => (articles.length ? articles : ["_"]).map((slug) => ({ lang, slug })));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params;
  const s = cleanSlug(slug);
  if (!isLocale(lang) || !s) return {};
  const [{ articles }, { seo }] = await Promise.all([listNews(lang), getSitePage("news", lang)]);
  const a = articles.find((x) => x.slug === s);
  if (!a) return {};
  return {
    title: `${a.title} | ${seo.title.split("|").pop()?.trim() ?? ""}`,
    description: (a.excerpt || a.body).slice(0, 200),
    openGraph: {
      type: "article",
      publishedTime: a.publishedAt,
      images: a.cover && !a.cover.startsWith("/media/content/") ? [a.cover] : undefined,
    },
    alternates: { languages: { th: `/th/news/${a.slug}`, en: `/en/news/${a.slug}` } },
  };
}

// slug ที่เพิ่มหลัง build (ยังไม่มีหน้าที่สร้างไว้ล่วงหน้า) จะถูกสร้างตอนมีคนเปิดครั้งแรก
// ต้องอ่าน params ภายใน <Suspense> ไม่งั้นหน้าใหม่จะได้ 404 จนกว่าจะ build ใหม่
export default function ArticlePage({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <ArticlePageContent params={params} />
    </Suspense>
  );
}

async function ArticlePageContent({ params }: { params: Props["params"] }) {
  const { lang, slug } = await params;
  const s = cleanSlug(slug);
  if (!isLocale(lang) || !s) notFound(); // slug ผิดรูปแบบ → 404 ทันที ไม่แตะฐานข้อมูล
  const t = await getSitePage("news", lang);
  let { articles } = await listNews(lang);
  let a = articles.find((x) => x.slug === s);
  if (!a) {
    // ไม่เจอในแคช (เช่น เพิ่งเพิ่ม/เปลี่ยน slug) → ตรวจว่ามีจริงแบบถูก ๆ ก่อน แล้วจึงอ่านจากฐานข้อมูลตรง
    await connection();
    if (!(await articleExists(s))) notFound();
    ({ articles } = await listNews(lang, true));
    a = articles.find((x) => x.slug === s);
  }
  if (!a) notFound();
  const base = href(lang, "news");
  const paragraphs = a.body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const related = articles.filter((x) => x.id !== a.id && (!a.categorySlug || x.categorySlug === a.categorySlug)).slice(0, 3);

  return (
    <SiteMain>
      <section className="case-intro" {...c}>
        <div className="case-container" {...c}>
          <Link className="back-link" href={base} {...c}>
            {t.article.back}
          </Link>
          {a.categorySlug && (
            <p {...c}>
              <Link href={`${base}/category/${a.categorySlug}`} className="category-label" {...c}>
                {a.categoryName}
              </Link>
            </p>
          )}
          <h1 {...c}>{a.title}</h1>
          <p className="text-sm text-slate-500 mt-3" {...c}>
            {t.article.published} <time dateTime={a.publishedAt}>{formatDate(a.publishedAt, lang)}</time>
          </p>
        </div>
      </section>
      <section className="case-body" {...c}>
        <div className="case-container" {...c}>
          <article className="max-w-3xl" {...c}>
            {a.cover && (
              // eslint-disable-next-line @next/next/no-img-element -- รูปปกจากหลังบ้าน
              <img src={a.cover} alt="" className="w-full rounded-2xl border border-slate-200 mb-8" {...c} />
            )}
            {a.excerpt && (
              <p className="text-lg font-medium text-slate-700 leading-relaxed mb-6" {...c}>
                {a.excerpt}
              </p>
            )}
            {paragraphs.map((p, i) => (
              <p key={i} className="text-slate-700 leading-loose mb-5 whitespace-pre-line" {...c}>
                {p}
              </p>
            ))}
            <div className="case-contact mt-10" {...c}>
              <h2 {...c}>{t.article.contactTitle}</h2>
              <Link href={href(lang, "contact")} {...c}>
                {t.article.contactButton}
              </Link>
            </div>
          </article>
          {related.length > 0 && (
            <div className="mt-14" {...c}>
              <h2 className="text-xl font-bold text-slate-900 mb-5" {...c}>
                {t.article.related}
              </h2>
              <ArticleCards articles={related} lang={lang} readMore={t.list.readMore} />
            </div>
          )}
          <Link className="back-link bottom-back" href={base} {...c}>
            {t.article.back}
          </Link>
        </div>
      </section>
    </SiteMain>
  );
}
