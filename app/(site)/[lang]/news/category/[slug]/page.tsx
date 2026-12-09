import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { LOCALES, isLocale } from "@/lib/i18n";
import { getSitePage } from "@/lib/cms/store";
import { listNews, newsSlugs } from "@/lib/site/news";
import { cleanSlug, newsCategoryExists } from "@/lib/site/slug-guard";
import NewsView from "@/components/site/NewsView";

// หมวดบทความ /news/category/<slug> (slug แก้ได้ที่ หลังบ้าน > เนื้อหา > จัดกลุ่มเนื้อหา)
type Props = PageProps<"/[lang]/news/category/[slug]">;

export async function generateStaticParams() {
  const { categories } = await newsSlugs();
  return LOCALES.flatMap((lang) => (categories.length ? categories : ["_"]).map((slug) => ({ lang, slug })));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params;
  const s = cleanSlug(slug);
  if (!isLocale(lang) || !s) return {};
  const [{ categories }, { seo }] = await Promise.all([listNews(lang), getSitePage("news", lang)]);
  const cat = categories.find((x) => x.slug === s);
  if (!cat) return {};
  return {
    title: `${cat.name} | ${seo.title.split("|").pop()?.trim() ?? ""}`,
    description: cat.description || seo.description,
    alternates: { languages: { th: `/th/news/category/${cat.slug}`, en: `/en/news/category/${cat.slug}` } },
  };
}

// slug ที่เพิ่มหลัง build (ยังไม่มีหน้าที่สร้างไว้ล่วงหน้า) จะถูกสร้างตอนมีคนเปิดครั้งแรก
// ต้องอ่าน params ภายใน <Suspense> ไม่งั้นหน้าใหม่จะได้ 404 จนกว่าจะ build ใหม่
export default function NewsCategoryPage({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <NewsCategoryPageContent params={params} />
    </Suspense>
  );
}

async function NewsCategoryPageContent({ params }: { params: Props["params"] }) {
  const { lang, slug } = await params;
  const s = cleanSlug(slug);
  if (!isLocale(lang) || !s) notFound(); // slug ผิดรูปแบบ → 404 ทันที ไม่แตะฐานข้อมูล
  let { categories } = await listNews(lang);
  let cat = categories.find((x) => x.slug === s);
  let fresh = false;
  if (!cat) {
    // ไม่เจอในแคช (เช่น เพิ่งเพิ่ม/เปลี่ยน slug) → ตรวจว่ามีจริงแบบถูก ๆ ก่อน แล้วจึงอ่านจากฐานข้อมูลตรง
    await connection();
    if (!(await newsCategoryExists(s))) notFound();
    ({ categories } = await listNews(lang, (fresh = true)));
    cat = categories.find((x) => x.slug === s);
  }
  if (!cat) notFound();
  return <NewsView lang={lang} category={cat} fresh={fresh} />;
}
