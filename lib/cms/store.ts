import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import type { Locale } from "@/lib/i18n";
import { defaults, resolve, sanitize, type Resolved, type Stored } from "./fields";
import { SITE_PAGES, type PageKey } from "./pages";

export type PageFields<K extends PageKey> = (typeof SITE_PAGES)[K]["fields"];
export type PageContent<K extends PageKey> = Resolved<PageFields<K>>;

export const pageTag = (key: PageKey) => `site-page:${key}`;

// ค่าที่เก็บไว้ (ยังไม่แปลภาษา) สำหรับหน้าแก้ไขในหลังบ้าน
export async function getStoredPage<K extends PageKey>(key: K): Promise<Stored<PageFields<K>>> {
  const fields = SITE_PAGES[key].fields as PageFields<K>;
  const row = await prisma.sitePage.findUnique({ where: { key } });
  return row ? sanitize(fields, row.data) : defaults(fields);
}

// เนื้อหาหน้าเว็บตามภาษา แคชไว้จนกว่าจะแก้ในหลังบ้าน (บันทึกแล้วล้างแคชทันที)
// ถ้าเชื่อมฐานข้อมูลไม่ได้ จะใช้ข้อความเริ่มต้นจากต้นแบบ
export async function getSitePage<K extends PageKey>(key: K, locale: Locale): Promise<PageContent<K>> {
  "use cache";
  cacheTag(pageTag(key));
  // อายุแคชสั้น (revalidate 1 นาที): ถ้ารันหลาย process, revalidateTag ล้างได้แค่ process เดียว
  // เช่น ปิด "แสดงราคาบริการ" แล้ว process อื่นต้องเลิกแสดงราคาภายใน ~1 นาที (ดู lib/site/products.ts)
  cacheLife("minutes");
  const fields = SITE_PAGES[key].fields as PageFields<K>;
  const stored = await getStoredPage(key).catch(() => defaults(fields));
  return resolve(fields, stored, locale);
}

// อ่านตรงจากฐานข้อมูล (ไม่ผ่านแคช) ใช้เมื่อหาในแคชไม่เจอ เช่น เพิ่งเปลี่ยน slug ในหลังบ้าน
export async function getSitePageFresh<K extends PageKey>(key: K, locale: Locale): Promise<PageContent<K>> {
  const fields = SITE_PAGES[key].fields as PageFields<K>;
  return resolve(fields, await getStoredPage(key), locale);
}
