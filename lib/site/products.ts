import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { pick, type Locale } from "@/lib/i18n";
import { toProduct } from "@/lib/repo/catalog";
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


async function load() {
  const [rows, categories] = await Promise.all([
    prisma.product
      .findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }] })
      .catch(() => []),
    prisma.category.findMany({ orderBy: { name: "asc" } }).catch(() => []),
  ]);
  return { products: rows.map(toProduct), categories };
}

async function published() {
  "use cache";
  cacheTag(PRODUCTS_TAG);
  cacheLife("days");
  return load();
}

// fresh = อ่านจากฐานข้อมูลตรง (ใช้เมื่อหา slug ในแคชไม่เจอ เช่น เพิ่งเพิ่มสินค้า)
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
