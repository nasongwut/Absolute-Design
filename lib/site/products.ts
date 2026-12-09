import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { pick, type Locale } from "@/lib/i18n";
import type { ProductAvailability, ProductCondition } from "@/lib/products";
import { publicImage } from "./data-image";

// สินค้าสำหรับหน้าเว็บ /products (เฉพาะที่เปิดขาย) แปลตามภาษาแล้ว
// แก้สินค้า/กลุ่มสินค้าในหลังบ้าน → revalidateTag(PRODUCTS_TAG) หน้าเว็บอัปเดตทันที
export const PRODUCTS_TAG = "site-products";

export type PublicProduct = {
  id: string;
  slug: string;
  partNo: string;
  title: string;
  description: string;
  brand: string;
  categoryId: string; // "" = ไม่มีกลุ่ม
  categoryName: string;
  categorySlug: string;
  condition: ProductCondition;
  conditionDetail: string;
  availability: ProductAvailability;
  price: number | null; // null = ไม่แสดงราคา
  priceNote: string;
  quantity: number | null; // null = ไม่แสดงจำนวน
  warrantyMonths: number | null;
  warrantyProvider: string;
  warrantyTerms: string;
  manufactureYear: number | null;
  image: string;
  gallery: string[];
};


// คอลัมน์ที่หน้าเว็บใช้จริง (ไม่อ่าน imageUrl ที่อาจเป็น data URL หลาย MB — ดูด้านล่าง)
const COLUMNS = {
  id: true,
  slug: true,
  sku: true,
  name: true,
  nameEn: true,
  description: true,
  descriptionEn: true,
  price: true,
  stock: true,
  categoryId: true,
  updatedAt: true,
  brand: true,
  condition: true,
  conditionDetail: true,
  conditionDetailEn: true,
  availability: true,
  showPrice: true,
  priceNote: true,
  priceNoteEn: true,
  showStock: true,
  warrantyMonths: true,
  warrantyProvider: true,
  warrantyTerms: true,
  warrantyTermsEn: true,
  manufactureYear: true,
  gallery: true,
} as const;

async function load() {
  const [rows, images, categories] = await Promise.all([
    prisma.product
      .findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }], select: COLUMNS })
      .catch(() => []),
    // รูปหลัก: data URL ส่งต่อเป็น /media/product/<id> อยู่แล้ว จึงอ่านแค่ 5 ตัวแรกพอ ("data:")
    prisma.$queryRaw<{ id: string; img: string }[]>`
      SELECT id, CASE WHEN left("imageUrl", 5) = 'data:' THEN 'data:' ELSE "imageUrl" END AS img
      FROM products WHERE "isActive" = true`.catch(() => []),
    prisma.category.findMany({ orderBy: { name: "asc" } }).catch(() => []),
  ]);
  const img = new Map(images.map((r) => [r.id, r.img]));
  return {
    products: rows.map((p) => ({
      ...p,
      price: Number(p.price),
      updatedAt: p.updatedAt.toISOString(),
      imageUrl: img.get(p.id) ?? "",
      gallery: Array.isArray(p.gallery) ? p.gallery.filter((g): g is string => typeof g === "string") : [],
    })),
    categories,
  };
}

async function published() {
  "use cache";
  cacheTag(PRODUCTS_TAG);
  // อายุแคชสั้น: preset "minutes" = revalidate 1 นาที, expire 1 ชม. (expire ≥ 5 นาที จึงยัง prerender ได้)
  // เหตุผล: ถ้ารันหลาย process (PM2 cluster) revalidateTag() ล้างแคชได้แค่ process ที่รับคำขอแก้ไข
  // process อื่นจะยังแสดงราคา/สินค้าที่ซ่อนหรือปิดขายแล้ว จนกว่าแคชหมดอายุ → ต้องให้หมดอายุเร็ว
  // (แนะนำรัน 1 instance หรือใช้ cache handler กลาง ดู node_modules/next/dist/docs/01-app/02-guides/self-hosting.md)
  cacheLife("minutes");
  return load();
}

// fresh = อ่านจากฐานข้อมูลตรง (ใช้เมื่อหา slug ในแคชไม่เจอ เช่น เพิ่งเพิ่มสินค้า)
// หน้า /products/<slug> ตรวจว่ามี slug จริงก่อน (lib/site/slug-guard.ts) จึงไม่ถูกเรียกด้วย slug สุ่ม
export async function listProducts(locale: Locale, fresh = false) {
  const { products, categories } = fresh ? await load() : await published();
  const catName = new Map(categories.map((c) => [c.id, pick(c.name, c.nameEn, locale)]));
  const catSlug = new Map(categories.map((c) => [c.id, c.slug]));
  const list: PublicProduct[] = products.map((p) => ({
    id: p.id,
    slug: p.slug,
    partNo: p.sku,
    title: pick(p.name, p.nameEn, locale),
    description: pick(p.description, p.descriptionEn, locale),
    brand: p.brand,
    categoryId: p.categoryId ?? "",
    categoryName: (p.categoryId && catName.get(p.categoryId)) || "",
    categorySlug: (p.categoryId && catSlug.get(p.categoryId)) || "",
    condition: p.condition,
    conditionDetail: pick(p.conditionDetail, p.conditionDetailEn, locale),
    availability: p.availability,
    price: p.showPrice ? p.price : null,
    priceNote: pick(p.priceNote, p.priceNoteEn, locale),
    quantity: p.showStock ? p.stock : null,
    warrantyMonths: p.warrantyMonths,
    warrantyProvider: p.warrantyProvider,
    warrantyTerms: pick(p.warrantyTerms, p.warrantyTermsEn, locale),
    manufactureYear: p.manufactureYear,
    image: publicImage("product", p.id, p.imageUrl, p.updatedAt),
    gallery: p.gallery,
  }));
  // ตัวกรอง: แสดงเฉพาะหมวด/แบรนด์/สภาพที่มีสินค้าจริง
  const usedCats = new Set(list.map((p) => p.categoryId));
  return {
    products: list,
    categories: categories
      .filter((c) => usedCats.has(c.id))
      .map((c) => ({ id: c.id, slug: c.slug, name: pick(c.name, c.nameEn, locale) })),
    hasUncategorized: usedCats.has(""),
    brands: [...new Set(list.map((p) => p.brand).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    conditions: (["new", "used"] as const).filter((c) => list.some((p) => p.condition === c)),
  };
}

export async function getProduct(locale: Locale, slug: string, fresh = false) {
  const data = await listProducts(locale, fresh);
  const product = data.products.find((p) => p.slug === slug) ?? null;
  return { product, data };
}

// ทุก slug ของสินค้า/หมวด (ใช้สร้างหน้าล่วงหน้าตอน build)
export async function productSlugs() {
  const { products, categories } = await published();
  const used = new Set(products.map((p) => p.categoryId));
  return { products: products.map((p) => p.slug), categories: categories.filter((c) => used.has(c.id)).map((c) => c.slug) };
}
