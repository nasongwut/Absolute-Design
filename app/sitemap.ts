import type { MetadataRoute } from "next";
import { LOCALES } from "@/lib/i18n";
import { siteBaseUrl } from "@/lib/site/base-url";
import { listProducts } from "@/lib/site/products";
import { listServices } from "@/lib/site/services";
import { serviceCardSlugs } from "@/lib/site/service-cards";
import { listNews } from "@/lib/site/news";
import { listWorks } from "@/lib/site/works";

// /sitemap.xml: ทุกหน้าของเว็บไซต์ทั้ง 2 ภาษา (อัปเดตอัตโนมัติเมื่อแก้ข้อมูลในหลังบ้าน)
// ไม่รวมหลังบ้าน (/ab-admin) และ API
type Entry = MetadataRoute.Sitemap[number];
type Freq = Entry["changeFrequency"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [base, products, services, cards, news, works] = await Promise.all([
    siteBaseUrl(),
    listProducts("th"),
    listServices("th"),
    serviceCardSlugs(),
    listNews("th"),
    listWorks("th"),
  ]);

  // 1 path → 1 รายการต่อภาษา พร้อมลิงก์ภาษาอื่น (hreflang)
  const page = (path: string, priority: number, changeFrequency: Freq, lastModified?: string): Entry[] =>
    LOCALES.map((lang) => ({
      url: `${base}/${lang}${path}`,
      ...(lastModified ? { lastModified } : {}),
      changeFrequency,
      priority,
      alternates: { languages: Object.fromEntries(LOCALES.map((l) => [l, `${base}/${l}${path}`])) },
    }));

  return [
    ...page("", 1, "weekly"),
    ...page("/about", 0.8, "monthly"),
    ...page("/services", 0.9, "monthly"),
    ...page("/products", 0.9, "weekly"),
    ...page("/portfolio", 0.8, "weekly"),
    ...page("/news", 0.7, "weekly"),
    ...page("/contact", 0.8, "yearly"),
    ...page("/privacy-policy", 0.2, "yearly"),
    // บริการหลัก 4 ใบ + รายการบริการ + กลุ่มบริการ
    ...[...new Set([...cards, ...services.services.map((s) => s.slug)])].flatMap((slug) => page(`/services/${encodeURIComponent(slug)}`, 0.8, "monthly")),
    ...services.groups.flatMap((g) => page(`/services/group/${encodeURIComponent(g.slug)}`, 0.6, "monthly")),
    // สินค้า + หมวดสินค้า
    ...products.products.flatMap((p) => page(`/products/${encodeURIComponent(p.slug)}`, 0.7, "weekly")),
    ...products.categories.flatMap((c) => page(`/products/category/${encodeURIComponent(c.slug)}`, 0.6, "weekly")),
    // ผลงาน
    ...works.flatMap((w) => page(`/portfolio/${encodeURIComponent(w.slug)}`, 0.6, "monthly")),
    // บทความ + หมวดบทความ
    ...news.articles.flatMap((a) => page(`/news/${encodeURIComponent(a.slug)}`, 0.6, "monthly", a.publishedAt)),
    ...news.categories.flatMap((c) => page(`/news/category/${encodeURIComponent(c.slug)}`, 0.5, "weekly")),
  ];
}
