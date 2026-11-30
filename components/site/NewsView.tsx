import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import { getSitePage } from "@/lib/cms/store";
import { href } from "@/lib/site/dictionary";
import { listNews, type PublicArticle, type PublicNewsCategory } from "@/lib/site/news";
import SiteMain from "./SiteMain";

// บทความและข่าวสาร: หน้ารวม /news และหน้าหมวดหมู่ /news/category/<slug>
const c = { "data-astro-cid-dg5c2hnf": "" };

export const formatDate = (iso: string, lang: Locale) =>
  new Intl.DateTimeFormat(lang === "th" ? "th-TH" : "en-GB", { dateStyle: "long", timeZone: "Asia/Bangkok" }).format(new Date(iso));

export function ArticleCards({ articles, lang, readMore }: { articles: PublicArticle[]; lang: Locale; readMore: string }) {
  const base = href(lang, "news");
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6" {...c}>
      {articles.map((a) => (
        <Link
          key={a.id}
          href={`${base}/${a.slug}`}
          className="work-card group flex flex-col rounded-2xl border border-slate-200 bg-white overflow-hidden hover:border-[#008080]/40 hover:shadow-lg transition-all"
          {...c}
        >
          {a.cover ? (
            // eslint-disable-next-line @next/next/no-img-element -- รูปปกจากหลังบ้าน
            <img src={a.cover} alt="" loading="lazy" className="w-full aspect-video object-cover bg-slate-100" {...c} />
          ) : (
            <div className="w-full aspect-video bg-gradient-to-br from-slate-100 via-white to-[#008080]/10 flex items-center justify-center" {...c}>
              {/* eslint-disable-next-line @next/next/no-img-element -- โลโก้แทนรูปปก */}
              <img src="/site/logo-mark.png" alt="" className="w-16 h-16 object-contain opacity-30" {...c} />
            </div>
          )}
          <div className="flex flex-1 flex-col p-5" {...c}>
            <p className="text-xs text-slate-500 mb-2" {...c}>
              {a.categoryName && <span className="font-bold text-[#008080]">{a.categoryName} · </span>}
              <time dateTime={a.publishedAt}>{formatDate(a.publishedAt, lang)}</time>
            </p>
            <h2 className="text-lg font-bold text-slate-900 group-hover:text-[#008080] mb-2 leading-snug" {...c}>
              {a.title}
            </h2>
            {a.excerpt && (
              <p className="text-sm text-slate-600 leading-relaxed line-clamp-3 mb-4" {...c}>
                {a.excerpt}
              </p>
            )}
            <span className="mt-auto text-sm font-bold text-[#008080]" {...c}>
              {readMore}
            </span>
          </div>
        </Link>
      ))}
    </div>
  );
}

function CategoryChips({ categories, lang, active, allText }: { categories: PublicNewsCategory[]; lang: Locale; active?: string; allText: string }) {
  if (!categories.length) return null;
  const base = href(lang, "news");
  const chip = (on: boolean) =>
    `rounded-xl border px-4 py-2 text-sm font-bold transition-colors ${on ? "border-[#008080] bg-[#008080] text-white" : "border-slate-200 bg-white text-slate-700 hover:border-[#008080] hover:text-[#008080]"}`;
  return (
    <nav className="flex flex-wrap justify-center gap-2 mb-8" aria-label={allText} {...c}>
      <Link href={base} className={chip(!active)} aria-current={!active ? "page" : undefined} {...c}>
        {allText}
      </Link>
      {categories.map((x) => (
        <Link key={x.id} href={`${base}/category/${x.slug}`} className={chip(active === x.slug)} aria-current={active === x.slug ? "page" : undefined} {...c}>
          {x.name} <span className="opacity-70">({x.count})</span>
        </Link>
      ))}
    </nav>
  );
}

export default async function NewsView({ lang, category, fresh = false }: { lang: Locale; category?: PublicNewsCategory; fresh?: boolean }) {
  const [t, { articles, categories }] = await Promise.all([getSitePage("news", lang), listNews(lang, fresh)]);
  const shown = category ? articles.filter((a) => a.categorySlug === category.slug) : articles;
  return (
    <SiteMain>
      <section className="site-cover relative overflow-hidden bg-slate-50 py-12 sm:py-16" {...c}>
        {t.hero.image && (
          // eslint-disable-next-line @next/next/no-img-element -- ภาพพื้นหลังจาง ๆ
          <img src={t.hero.image} alt="" className="absolute inset-0 w-full h-full object-cover opacity-[0.16]" {...c} />
        )}
        <div className="relative z-10 max-w-5xl mx-auto px-5 sm:px-8 text-center" {...c}>
          {category && (
            <p className="text-sm font-bold text-[#008080] mb-3" {...c}>
              {t.list.categoryTitle}
            </p>
          )}
          <h1 className="text-3xl sm:text-5xl font-black text-slate-900 mb-5" {...c}>
            {category ? category.name : t.hero.title}
          </h1>
          {(category ? category.description : t.hero.text) && (
            <p className="max-w-3xl mx-auto text-base sm:text-lg font-bold text-slate-900" {...c}>
              {category ? category.description : t.hero.text}
            </p>
          )}
        </div>
      </section>
      <section className="bg-white py-10 sm:py-12" {...c}>
        <div className="max-w-6xl mx-auto px-5 sm:px-8" {...c}>
          <CategoryChips categories={categories} lang={lang} active={category?.slug} allText={t.list.all} />
          {shown.length ? (
            <ArticleCards articles={shown} lang={lang} readMore={t.list.readMore} />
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
