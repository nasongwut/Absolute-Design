import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n";
import { getSitePage } from "@/lib/cms/store";
import ProductsView from "@/components/site/ProductsView";

// สินค้า: ข้อความแก้ได้ที่หลังบ้าน > เว็บไซต์ > สินค้า (หน้า)
// รายการสินค้าจัดการที่ หลังบ้าน > สินค้า (เฉพาะสินค้าที่ "เปิดขาย" จะแสดงบนเว็บ)
export async function generateMetadata({ params }: PageProps<"/[lang]/products">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const { seo } = await getSitePage("products", lang);
  return { title: seo.title, description: seo.description, alternates: { languages: { th: "/th/products", en: "/en/products" } } };
}

export default async function ProductsPage({ params }: PageProps<"/[lang]/products">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <ProductsView lang={lang} />;
}
