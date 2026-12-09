// ข้อมูลสำหรับหน้าเว็บไซต์ (frontend) แปลเป็นภาษาที่ขอแล้ว
// - ใช้ได้ 2 ทาง: เรียกฟังก์ชันตรง ๆ จาก Server Component หรือผ่าน /api/public/* (app/api/public)
// - คืนเฉพาะข้อมูลที่เปิดเผยได้: สินค้า/บริการที่เปิดขาย, เนื้อหาที่เผยแพร่แล้ว
// - ข้อความที่ยังไม่ได้แปลจะใช้ภาษาไทยแทน (ดู pick ใน lib/i18n.ts)
import { prisma } from "@/lib/prisma";
import { pick, type Locale } from "@/lib/i18n";
import { dayNames, sanitizeHours, summarizeHours } from "@/lib/business-hours";
import { stockState, type StockState } from "@/lib/products";
import { formatDuration } from "@/lib/services";
import { getSitePage } from "@/lib/cms/store";
import { publicImage } from "@/lib/site/data-image";

type Named = { id: string; name: string; nameEn: string };
const ref = (g: Named | null, locale: Locale) =>
  g ? { id: g.id, name: pick(g.name, g.nameEn, locale) } : null;

const clampInt = (v: unknown, def: number, min: number, max: number) => {
  const n = Number(v);
  return Number.isInteger(n) ? Math.min(Math.max(n, min), max) : def;
};

// รูปหลัก/รูปปก: ไม่อ่านค่าเต็มจากฐานข้อมูล เพราะข้อมูลเก่าอาจเป็น data URL หลาย MB
// อ่านแค่ "data:" (5 ตัวแรก) แล้วส่งเป็น /media/<kind>/<id>?v=... ผ่าน publicImage() — แบบเดียวกับ lib/site/products.ts
type ImgRow = { id: string; img: string };
async function imagesOf(kind: "product" | "service" | "content", ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const rows =
    kind === "product"
      ? await prisma.$queryRaw<ImgRow[]>`
          SELECT id, CASE WHEN left("imageUrl", 5) = 'data:' THEN 'data:' ELSE "imageUrl" END AS img
          FROM products WHERE id = ANY(${ids})`
      : kind === "service"
        ? await prisma.$queryRaw<ImgRow[]>`
            SELECT id, CASE WHEN left("imageUrl", 5) = 'data:' THEN 'data:' ELSE "imageUrl" END AS img
            FROM services WHERE id = ANY(${ids})`
        : await prisma.$queryRaw<ImgRow[]>`
            SELECT id, CASE WHEN left("coverUrl", 5) = 'data:' THEN 'data:' ELSE "coverUrl" END AS img
            FROM contents WHERE id = ANY(${ids})`;
  return new Map(rows.map((r) => [r.id, r.img]));
}
const NAMED = { select: { id: true, name: true, nameEn: true } } as const;

// ───────────── บริษัท ─────────────

export type PublicCompany = Awaited<ReturnType<typeof getCompany>>;

export async function getCompany(locale: Locale) {
  const c = await prisma.companySetting.findUnique({ where: { id: 1 } });
  if (!c) return null;
  const hours = sanitizeHours(c.hours);
  const names = dayNames(locale);
  return {
    name: pick(c.nameTh, c.nameEn, locale),
    nameTh: c.nameTh,
    nameEn: c.nameEn,
    taxId: c.taxId,
    branch: c.branch,
    phone: c.phone,
    email: c.email,
    website: c.website,
    lineId: c.lineId,
    whatsapp: c.whatsapp,
    wechat: c.wechat,
    address: pick(c.address, c.addressEn, locale),
    province: c.province,
    postalCode: c.postalCode,
    location: c.latitude !== null && c.longitude !== null ? { lat: c.latitude, lng: c.longitude } : null,
    hours: hours.map((h, i) => ({ day: names[i], ...h })),
    hoursSummary: summarizeHours(hours, locale),
    hoursNote: pick(c.hoursNote, c.hoursNoteEn, locale),
    logo: c.logoUrl,
  };
}

// ───────────── สินค้า ─────────────

export type PublicProduct = {
  id: string;
  sku: string;
  name: string;
  description: string;
  price: number | null; // null = ไม่แสดงราคา (ตั้ง "แสดงราคา" ไว้ปิด) — ไม่เปิดเผยราคาที่ซ่อนบนหน้าเว็บ
  imageUrl: string; // "" = ไม่มีรูป · "/media/product/<id>?v=..." = รูปที่เก็บในระบบ (path บนโดเมนเว็บไซต์) · อื่น ๆ = ลิงก์ https เต็ม
  stockStatus: StockState | null; // ok | low | out เฉพาะสินค้าที่ตั้ง "แสดงจำนวน" ไว้ · null = ไม่เปิดเผย (เหมือนหน้าเว็บ)
  category: { id: string; name: string } | null;
  translated: boolean; // มีข้อความภาษาที่ขอจริง (false = ใช้ภาษาไทยแทน)
};

// อ่านเฉพาะคอลัมน์ที่ใช้ (ไม่อ่าน imageUrl ตรง ๆ — ดู imagesOf)
const PRODUCT_SELECT = {
  id: true,
  sku: true,
  name: true,
  nameEn: true,
  description: true,
  descriptionEn: true,
  price: true,
  showPrice: true,
  stock: true,
  lowStockAt: true,
  showStock: true,
  updatedAt: true,
  category: NAMED,
} as const;
type DbProduct = Awaited<ReturnType<typeof prisma.product.findMany<{ select: typeof PRODUCT_SELECT }>>>[number];

function toPublicProduct(p: DbProduct, img: Map<string, string>, locale: Locale): PublicProduct {
  return {
    id: p.id,
    sku: p.sku,
    name: pick(p.name, p.nameEn, locale),
    description: pick(p.description, p.descriptionEn, locale),
    price: p.showPrice ? Number(p.price) : null,
    imageUrl: publicImage("product", p.id, img.get(p.id) ?? "", p.updatedAt),
    stockStatus: p.showStock ? stockState(p) : null,
    category: ref(p.category, locale),
    translated: locale === "th" || Boolean(p.nameEn.trim()),
  };
}

export async function listProducts(locale: Locale, opts: { category?: string | null } = {}) {
  const list = await prisma.product.findMany({
    where: { isActive: true, ...(opts.category ? { categoryId: opts.category } : {}) },
    select: PRODUCT_SELECT,
    orderBy: { createdAt: "desc" },
  });
  const img = await imagesOf("product", list.map((p) => p.id));
  return list.map((p) => toPublicProduct(p, img, locale));
}

// หาได้ทั้ง id และ SKU (ไม่สนตัวพิมพ์) เช่น /products/DESK-120
export async function getProduct(locale: Locale, idOrSku: string) {
  const p = await prisma.product.findFirst({
    where: { isActive: true, OR: [{ id: idOrSku }, { sku: idOrSku.toUpperCase() }] },
    select: PRODUCT_SELECT,
  });
  return p ? toPublicProduct(p, await imagesOf("product", [p.id]), locale) : null;
}

export async function listCategories(locale: Locale) {
  const list = await prisma.category.findMany({
    orderBy: { createdAt: "asc" },
    include: { _count: { select: { products: { where: { isActive: true } } } } },
  });
  return list.map((c) => ({
    id: c.id,
    name: pick(c.name, c.nameEn, locale),
    description: pick(c.description, c.descriptionEn, locale),
    productCount: c._count.products,
  }));
}

// ───────────── บริการ ─────────────

export type PublicService = {
  id: string;
  code: string;
  name: string;
  description: string;
  price: number | null; // null = ไม่แสดงราคา (หลังบ้าน > เว็บไซต์ > บริการ > "แสดงราคาบริการ" = ไม่แสดง) เหมือนหน้าเว็บ
  durationMin: number; // 0 = ไม่ระบุ
  durationText: string; // เช่น "1 ชม. 30 นาที" / "1 hr 30 min"
  imageUrl: string; // เหมือน PublicProduct.imageUrl (/media/service/<id>?v=... สำหรับรูปที่เก็บในระบบ)
  group: { id: string; name: string } | null;
  translated: boolean;
};

const SERVICE_SELECT = {
  id: true,
  code: true,
  name: true,
  nameEn: true,
  description: true,
  descriptionEn: true,
  price: true,
  durationMin: true,
  updatedAt: true,
  group: NAMED,
} as const;
type DbService = Awaited<ReturnType<typeof prisma.service.findMany<{ select: typeof SERVICE_SELECT }>>>[number];

// หน้าเว็บ /services/<slug> แสดงราคาเมื่อ detail.showPrice = "yes" และราคา > 0 เท่านั้น → API ใช้กติกาเดียวกัน
async function servicePriceVisible() {
  const page = await getSitePage("services", "th").catch(() => null);
  return page?.detail.showPrice === "yes";
}

function toPublicService(s: DbService, img: Map<string, string>, locale: Locale, showPrice: boolean): PublicService {
  const price = Number(s.price);
  return {
    id: s.id,
    code: s.code,
    name: pick(s.name, s.nameEn, locale),
    description: pick(s.description, s.descriptionEn, locale),
    price: showPrice && price > 0 ? price : null,
    durationMin: s.durationMin,
    durationText: formatDuration(s.durationMin, locale),
    imageUrl: publicImage("service", s.id, img.get(s.id) ?? "", s.updatedAt),
    group: ref(s.group, locale),
    translated: locale === "th" || Boolean(s.nameEn.trim()),
  };
}

export async function listServices(locale: Locale, opts: { group?: string | null } = {}) {
  const [list, showPrice] = await Promise.all([
    prisma.service.findMany({
      where: { isActive: true, ...(opts.group ? { groupId: opts.group } : {}) },
      select: SERVICE_SELECT,
      orderBy: { createdAt: "asc" },
    }),
    servicePriceVisible(),
  ]);
  const img = await imagesOf("service", list.map((s) => s.id));
  return list.map((s) => toPublicService(s, img, locale, showPrice));
}

export async function getService(locale: Locale, idOrCode: string) {
  const [s, showPrice] = await Promise.all([
    prisma.service.findFirst({
      where: { isActive: true, OR: [{ id: idOrCode }, { code: idOrCode.toUpperCase() }] },
      select: SERVICE_SELECT,
    }),
    servicePriceVisible(),
  ]);
  return s ? toPublicService(s, await imagesOf("service", [s.id]), locale, showPrice) : null;
}

export async function listServiceGroups(locale: Locale) {
  const list = await prisma.serviceGroup.findMany({
    orderBy: { createdAt: "asc" },
    include: { _count: { select: { services: { where: { isActive: true } } } } },
  });
  return list.map((g) => ({
    id: g.id,
    name: pick(g.name, g.nameEn, locale),
    description: pick(g.description, g.descriptionEn, locale),
    serviceCount: g._count.services,
  }));
}

// ───────────── เนื้อหา ─────────────

export type PublicContentSummary = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  coverUrl: string; // เหมือน PublicProduct.imageUrl (/media/content/<id>?v=... สำหรับรูปที่เก็บในระบบ)
  publishedAt: string;
  category: { id: string; name: string } | null;
  translated: boolean; // false = ยังไม่มีฉบับภาษาที่ขอ แสดงภาษาไทยแทน
};
export type PublicContent = PublicContentSummary & { body: string; updatedAt: string };

const published = { status: "published" as const, publishedAt: { not: null } };
const CONTENT_SUMMARY_SELECT = {
  id: true,
  slug: true,
  title: true,
  titleEn: true,
  excerpt: true,
  excerptEn: true,
  publishedAt: true,
  updatedAt: true,
  category: NAMED,
} as const;

export async function listContents(
  locale: Locale,
  opts: { category?: string | null; page?: unknown; pageSize?: unknown } = {}
) {
  const page = clampInt(opts.page, 1, 1, 10_000);
  const pageSize = clampInt(opts.pageSize, 12, 1, 50);
  const where = { ...published, ...(opts.category ? { categoryId: opts.category } : {}) };
  const [total, rows] = await Promise.all([
    prisma.content.count({ where }),
    prisma.content.findMany({
      where,
      // ไม่ดึงเนื้อหาเต็มและรูปปกในหน้ารายการ (รูปปกอ่านแยกด้วย imagesOf)
      select: CONTENT_SUMMARY_SELECT,
      orderBy: { publishedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  const img = await imagesOf("content", rows.map((c) => c.id));
  // เนื้อหาที่เผยแพร่แล้วมีฉบับอังกฤษครบทั้งหัวข้อและเนื้อหา หรือไม่มีเลย (ตรวจตอนบันทึก)
  const items: PublicContentSummary[] = rows.map((c) => {
    const en = locale === "en" && Boolean(c.titleEn.trim());
    return {
      id: c.id,
      slug: c.slug,
      title: en ? c.titleEn : c.title,
      excerpt: en ? c.excerptEn : c.excerpt,
      coverUrl: publicImage("content", c.id, img.get(c.id) ?? "", c.updatedAt),
      publishedAt: c.publishedAt!.toISOString(),
      category: ref(c.category, locale),
      translated: locale === "th" || en,
    };
  });
  return { items, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function getContent(locale: Locale, slug: string): Promise<PublicContent | null> {
  const c = await prisma.content.findFirst({
    where: { ...published, slug: slug.toLowerCase() },
    select: { ...CONTENT_SUMMARY_SELECT, body: true, bodyEn: true },
  });
  if (!c) return null;
  const img = await imagesOf("content", [c.id]);
  // แปลแล้ว = มีทั้งหัวข้อและเนื้อหาภาษาอังกฤษ ไม่งั้นแสดงฉบับไทยทั้งเรื่อง (ไม่ปนสองภาษา)
  const en = locale === "en" && Boolean(c.titleEn.trim() && c.bodyEn.trim());
  return {
    id: c.id,
    slug: c.slug,
    title: en ? c.titleEn : c.title,
    excerpt: en ? c.excerptEn : c.excerpt,
    body: en ? c.bodyEn : c.body,
    coverUrl: publicImage("content", c.id, img.get(c.id) ?? "", c.updatedAt),
    publishedAt: c.publishedAt!.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
    category: ref(c.category, locale),
    translated: locale === "th" || en,
  };
}

export async function listContentCategories(locale: Locale) {
  const list = await prisma.contentCategory.findMany({
    orderBy: { createdAt: "asc" },
    include: { _count: { select: { contents: { where: published } } } },
  });
  return list.map((c) => ({
    id: c.id,
    name: pick(c.name, c.nameEn, locale),
    description: pick(c.description, c.descriptionEn, locale),
    contentCount: c._count.contents,
  }));
}
