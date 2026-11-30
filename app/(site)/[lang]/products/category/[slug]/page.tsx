import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { LOCALES, isLocale } from "@/lib/i18n";
import { getSitePage } from "@/lib/cms/store";
import { decodeSlug } from "@/lib/slug";
import { listProducts, productSlugs } from "@/lib/site/products";
import ProductsView from "@/components/site/ProductsView";

// หมวดหมู่สินค้า /products/category/<slug> (slug แก้ได้ที่ หลังบ้าน > สินค้า > จัดกลุ่มสินค้า)
type Props = PageProps<"/[lang]/products/category/[slug]">;

export async function generateStaticParams() {
  const { categories } = await productSlugs();
  return LOCALES.flatMap((lang) => (categories.length ? categories : ["_"]).map((slug) => ({ lang, slug })));
}

async function findCategory(lang: "th" | "en", slug: string, fresh = false) {
  const { categories } = await listProducts(lang, fresh);
  return categories.find((c) => c.slug === decodeSlug(slug)) ?? null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const [cat, { seo }] = await Promise.all([findCategory(lang, slug), getSitePage("products", lang)]);
  if (!cat) return {};
  const site = seo.title.split("|").pop()?.trim() ?? "";
  return {
    title: `${cat.name} | ${site}`,
    description: seo.description,
    alternates: { languages: { th: `/th/products/category/${cat.slug}`, en: `/en/products/category/${cat.slug}` } },
  };
}

// slug ที่เพิ่มหลัง build (ยังไม่มีหน้าที่สร้างไว้ล่วงหน้า) จะถูกสร้างตอนมีคนเปิดครั้งแรก
// ต้องอ่าน params ภายใน <Suspense> ไม่งั้นหน้าใหม่จะได้ 404 จนกว่าจะ build ใหม่
export default function ProductCategoryPage({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <ProductCategoryPageContent params={params} />
    </Suspense>
  );
}

async function ProductCategoryPageContent({ params }: { params: Props["params"] }) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  let cat = await findCategory(lang, slug);
  let fresh = false;
  if (!cat) {
    await connection(); // ไม่เจอในแคช (เช่น เพิ่งเพิ่ม/เปลี่ยน slug) → อ่านจากฐานข้อมูลตรงอีกครั้งก่อนตอบ 404
    cat = await findCategory(lang, slug, (fresh = true));
  }
  if (!cat) notFound();
  return <ProductsView lang={lang} category={{ id: cat.id, name: cat.name, description: "" }} fresh={fresh} />;
}
