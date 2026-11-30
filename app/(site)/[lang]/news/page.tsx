import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n";
import { getSitePage } from "@/lib/cms/store";
import NewsView from "@/components/site/NewsView";

// บทความและข่าวสาร: ข้อความแก้ได้ที่หลังบ้าน > เว็บไซต์ > บทความและข่าวสาร (หน้า)
// บทความจัดการที่ หลังบ้าน > เนื้อหา (แสดงเฉพาะสถานะ "เผยแพร่")
export async function generateMetadata({ params }: PageProps<"/[lang]/news">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const { seo } = await getSitePage("news", lang);
  return { title: seo.title, description: seo.description, alternates: { languages: { th: "/th/news", en: "/en/news" } } };
}

export default async function NewsPage({ params }: PageProps<"/[lang]/news">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <NewsView lang={lang} />;
}
