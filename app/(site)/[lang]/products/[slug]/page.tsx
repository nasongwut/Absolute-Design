import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { LOCALES, isLocale } from "@/lib/i18n";
import { getSitePage } from "@/lib/cms/store";
import { href } from "@/lib/site/dictionary";
import { getProduct, productSlugs } from "@/lib/site/products";
import { cleanSlug, productExists } from "@/lib/site/slug-guard";
import ProductInfo from "@/components/site/ProductInfo";
import { ProductCard } from "@/components/site/ProductCard";
import SiteMain from "@/components/site/SiteMain";

// สินค้าแต่ละชิ้น /products/<slug> (slug แก้ได้ที่ หลังบ้าน > สินค้า > แก้ไขสินค้า)
const c = { "data-astro-cid-wvoby4lr": "" };
type Props = PageProps<"/[lang]/products/[slug]">;

export async function generateStaticParams() {
  const { products } = await productSlugs();
  return LOCALES.flatMap((lang) => (products.length ? products : ["_"]).map((slug) => ({ lang, slug })));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params;
  const s = cleanSlug(slug);
  if (!isLocale(lang) || !s) return {};
  const [{ product }, { seo }] = await Promise.all([getProduct(lang, s), getSitePage("products", lang)]);
  if (!product) return {};
  const site = seo.title.split("|").pop()?.trim() ?? "";
  return {
    title: `${product.title} (${product.partNo}) | ${site}`,
    description: (product.description || seo.description).slice(0, 200),
    openGraph: product.image && !product.image.startsWith("/media/product/") ? { images: [product.image] } : undefined,
    alternates: { languages: { th: `/th/products/${product.slug}`, en: `/en/products/${product.slug}` } },
  };
}

// slug ที่เพิ่มหลัง build (ยังไม่มีหน้าที่สร้างไว้ล่วงหน้า) จะถูกสร้างตอนมีคนเปิดครั้งแรก
// ต้องอ่าน params ภายใน <Suspense> ไม่งั้นหน้าใหม่จะได้ 404 จนกว่าจะ build ใหม่
export default function ProductPage({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <ProductPageContent params={params} />
    </Suspense>
  );
}

async function ProductPageContent({ params }: { params: Props["params"] }) {
  const { lang, slug } = await params;
  const s = cleanSlug(slug);
  if (!isLocale(lang) || !s) notFound(); // slug ผิดรูปแบบ → 404 ทันที ไม่แตะฐานข้อมูล
  const t = await getSitePage("products", lang);
  let { product, data } = await getProduct(lang, s);
  if (!product) {
    // ไม่เจอในแคช (เช่น เพิ่งเพิ่ม/เปลี่ยน slug) → ตรวจว่ามีจริงแบบถูก ๆ ก่อน แล้วจึงอ่านจากฐานข้อมูลตรง
    await connection();
    if (!(await productExists(s))) notFound();
    ({ product, data } = await getProduct(lang, s, true));
  }
  if (!product) notFound();
  const base = href(lang, "products");
  const texts = { filter: t.filter, labels: t.labels, card: t.card, dialog: t.dialog };
  const related = data.products.filter((p) => p.id !== product.id && p.categoryId === product.categoryId).slice(0, 3);

  return (
    <SiteMain>
      <section className="bg-slate-50/50 py-10 sm:py-14" {...c}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 font-['Prompt']" {...c}>
          <nav className="mb-6 flex flex-wrap items-center gap-2 text-sm text-slate-500" aria-label="breadcrumb" {...c}>
            <Link href={base} className="font-bold text-[#008080] hover:underline" {...c}>
              {t.page.back}
            </Link>
            {product.categorySlug && (
              <>
                <span aria-hidden="true">/</span>
                <Link href={`${base}/category/${product.categorySlug}`} className="hover:text-[#008080] hover:underline" {...c}>
                  {product.categoryName}
                </Link>
              </>
            )}
          </nav>
          <ProductInfo p={product} t={texts} locale={lang} contactHref={href(lang, "contact")} />
          {related.length > 0 && (
            <div className="mt-14" {...c}>
              <h2 className="text-xl font-bold text-slate-900 mb-5" {...c}>
                {t.page.related}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6" {...c}>
                {related.map((p) => (
                  <ProductCard key={p.id} p={p} t={texts} href={`${base}/${p.slug}`} />
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </SiteMain>
  );
}
