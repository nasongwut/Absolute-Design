import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { pick, type Locale } from "@/lib/i18n";
import { publicImage } from "./data-image";

// บทความ/ข่าวสารจากหลังบ้าน > เนื้อหา (เฉพาะสถานะ "เผยแพร่") แปลตามภาษาแล้ว
// แก้เนื้อหา/กลุ่มเนื้อหาในหลังบ้าน → revalidateTag(NEWS_TAG) หน้าเว็บอัปเดตทันที
export const NEWS_TAG = "site-news";

export type PublicArticle = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  cover: string;
  publishedAt: string; // ISO
  categorySlug: string;
  categoryName: string;
};

export type PublicNewsCategory = { id: string; slug: string; name: string; description: string; count: number };

// คอลัมน์ที่หน้าเว็บใช้ (ไม่อ่าน coverUrl ตรง ๆ — data URL แบบเก่าอาจใหญ่หลาย MB อ่านแยกด้านล่าง)
const COLUMNS = {
  id: true,
  slug: true,
  title: true,
  titleEn: true,
  excerpt: true,
  excerptEn: true,
  body: true,
  bodyEn: true,
  publishedAt: true,
  categoryId: true,
  createdAt: true,
  updatedAt: true,
} as const;

async function load() {
  const [rows, covers, categories] = await Promise.all([
    prisma.content
      .findMany({ where: { status: "published" }, orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }], select: COLUMNS })
      .catch(() => []),
    // รูปปก: data URL ส่งต่อเป็น /media/content/<id> อยู่แล้ว จึงอ่านแค่ 5 ตัวแรกพอ ("data:")
    prisma.$queryRaw<{ id: string; img: string }[]>`
      SELECT id, CASE WHEN left("coverUrl", 5) = 'data:' THEN 'data:' ELSE "coverUrl" END AS img
      FROM contents WHERE status = 'published'`.catch(() => []),
    prisma.contentCategory.findMany({ orderBy: { createdAt: "asc" } }).catch(() => []),
  ]);
  const cover = new Map(covers.map((r) => [r.id, r.img]));
  return {
    rows: rows.map((r) => ({
      ...r,
      coverUrl: cover.get(r.id) ?? "",
      publishedAt: (r.publishedAt ?? r.createdAt).toISOString(),
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    })),
    categories,
  };
}

async function published() {
  "use cache";
  cacheTag(NEWS_TAG);
  // อายุแคชสั้น (revalidate 1 นาที) — เนื้อหาที่ยกเลิกเผยแพร่ต้องหายจากทุก process เร็ว (ดู lib/site/products.ts)
  cacheLife("minutes");
  return load();
}

// fresh = อ่านจากฐานข้อมูลตรง (ใช้เมื่อหา slug ในแคชไม่เจอ เช่น เพิ่งเพิ่ม/เผยแพร่)
export async function listNews(locale: Locale, fresh = false) {
  const { rows, categories } = fresh ? await load() : await published();
  const byId = new Map(categories.map((c) => [c.id, c]));
  const articles: PublicArticle[] = rows.map((r) => {
    const c = r.categoryId ? byId.get(r.categoryId) : undefined;
    return {
      id: r.id,
      slug: r.slug,
      title: pick(r.title, r.titleEn, locale),
      excerpt: pick(r.excerpt, r.excerptEn, locale),
      body: pick(r.body, r.bodyEn, locale),
      cover: publicImage("content", r.id, r.coverUrl, r.updatedAt),
      publishedAt: r.publishedAt,
      categorySlug: c?.slug ?? "",
      categoryName: c ? pick(c.name, c.nameEn, locale) : "",
    };
  });
  const count = (id: string) => rows.filter((r) => r.categoryId === id).length;
  return {
    articles,
    categories: categories
      .filter((c) => count(c.id) > 0)
      .map<PublicNewsCategory>((c) => ({
        id: c.id,
        slug: c.slug,
        name: pick(c.name, c.nameEn, locale),
        description: pick(c.description, c.descriptionEn, locale),
        count: count(c.id),
      })),
  };
}

export async function newsSlugs() {
  const { rows, categories } = await published();
  const used = new Set(rows.map((r) => r.categoryId));
  return { articles: rows.map((r) => r.slug), categories: categories.filter((c) => used.has(c.id)).map((c) => c.slug) };
}
