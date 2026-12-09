import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { LOCALES, isLocale } from "@/lib/i18n";
import { getSitePage } from "@/lib/cms/store";
import { listProducts, productSlugs } from "@/lib/site/products";
import { cleanSlug, productCategoryExists } from "@/lib/site/slug-guard";
import ProductsView from "@/components/site/ProductsView";

// หมวดหมู่สินค้า /products/category/<slug> (slug แก้ได้ที่ หลังบ้าน > สินค้า > จัดกลุ่มสินค้า)
type Props = PageProps<"/[lang]/products/category/[slug]">;

export async function generateStaticParams() {
  const { categories } = await productSlugs();
  return LOCALES.flatMap((lang) => (categories.length ? categories : ["_"]).map((slug) => ({ lang, slug })));
}

async function findCategory(lang: "th" | "en", slug: string, fresh = false) {
  const { categories } = await listProducts(lang, fresh);
  return categories.find((c) => c.slug === slug) ?? null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params;
  const s = cleanSlug(slug);
  if (!isLocale(lang) || !s) return {};
  const [cat, { seo }] = await Promise.all([findCategory(lang, s), getSitePage("products", lang)]);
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
  const s = cleanSlug(slug);
  if (!isLocale(lang) || !s) notFound(); // slug ผิดรูปแบบ → 404 ทันที ไม่แตะฐานข้อมูล
  let cat = await findCategory(lang, s);
  let fresh = false;
  if (!cat) {
    // ไม่เจอในแคช (เช่น เพิ่งเพิ่ม/เปลี่ยน slug) → ตรวจว่ามีจริงแบบถูก ๆ ก่อน แล้วจึงอ่านจากฐานข้อมูลตรง
    await connection();
    if (!(await productCategoryExists(s))) notFound();
    cat = await findCategory(lang, s, (fresh = true));
  }
  if (!cat) notFound();
  return <ProductsView lang={lang} category={{ id: cat.id, name: cat.name, description: "" }} fresh={fresh} />;
}
