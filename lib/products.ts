// ชนิดข้อมูลและการตรวจสอบสินค้า/กลุ่มสินค้า ใช้ร่วมกันทั้งหน้าเว็บ (client) และ API (server)
import { parseSlug } from "./slug";

export type Product = {
  id: string;
  sku: string;
  slug: string; // ลิงก์หน้าเว็บ /th/products/<slug>
  name: string; // ภาษาไทย
  nameEn: string; // ภาษาอังกฤษ ("" = ยังไม่แปล)
  description: string;
  descriptionEn: string;
  price: number; // บาท ทศนิยมไม่เกิน 2 ตำแหน่ง
  stock: number;
  lowStockAt: number; // stock <= ค่านี้ถือว่าใกล้หมด
  imageUrl: string; // URL หรือ data URL ของรูป ("" = ไม่มีรูป)
  isActive: boolean; // false = ปิดการขาย (ซ่อนจากหน้าร้าน)
  categoryId: string | null;
  ccProductId: string | null; // ผูกกับ Part No. ในระบบควบคุมบริษัท → สต็อกมาจากที่นั่น
  createdAt: string;
  updatedAt: string;
} & ProductWeb;

// ข้อมูลที่แสดงบนหน้าเว็บ /products
export type ProductCondition = "new" | "used";
export type ProductAvailability = "in_stock" | "enquire" | "out_of_stock";
export type ProductWeb = {
  brand: string;
  condition: ProductCondition;
  conditionDetail: string;
  conditionDetailEn: string;
  availability: ProductAvailability;
  showPrice: boolean;
  priceNote: string;
  priceNoteEn: string;
  showStock: boolean;
  warrantyMonths: number | null;
  warrantyProvider: string;
  warrantyTerms: string;
  warrantyTermsEn: string;
  manufactureYear: number | null;
  gallery: string[];
  sortOrder: number;
};

export const CONDITION_LABEL: Record<ProductCondition, string> = { new: "ของใหม่", used: "มือสอง / ปรับสภาพ" };
export const AVAILABILITY_LABEL: Record<ProductAvailability, string> = {
  in_stock: "พร้อมจำหน่าย",
  enquire: "สอบถามสถานะสินค้า",
  out_of_stock: "สินค้าหมด",
};

export const WEB_DEFAULTS: ProductWeb = {
  brand: "",
  condition: "new",
  conditionDetail: "",
  conditionDetailEn: "",
  availability: "enquire",
  showPrice: false,
  priceNote: "",
  priceNoteEn: "",
  showStock: false,
  warrantyMonths: null,
  warrantyProvider: "",
  warrantyTerms: "",
  warrantyTermsEn: "",
  manufactureYear: null,
  gallery: [],
  sortOrder: 0,
};

export const MAX_GALLERY = 10;
// รูปที่อนุญาต: ไฟล์ในเว็บ (/site, /media), ลิงก์ https เท่านั้น (ไม่รับ http — mixed content) หรือ data URL (เฉพาะรูปหลัก)
export const IMG_URL = /^(\/(site|media)\/[\w\-./]+|https:\/\/[^\s"'<>]{1,2000})$/;

export type Category = {
  id: string;
  name: string;
  slug: string; // ลิงก์หน้าเว็บ /th/products/category/<slug>
  nameEn: string;
  description: string;
  descriptionEn: string;
  createdAt: string;
};

export type CategoryWithCount = Category & { productCount: number };

export type StockState = "ok" | "low" | "out";

export function stockState(p: Pick<Product, "stock" | "lowStockAt">): StockState {
  if (p.stock <= 0) return "out";
  if (p.stock <= p.lowStockAt) return "low";
  return "ok";
}

export const STOCK_LABEL: Record<StockState, string> = {
  ok: "พร้อมขาย",
  low: "ใกล้หมด",
  out: "หมดสต็อก",
};

export const MAX_IMAGE_BYTES = 1024 * 1024; // 1 MB

// ข้อมูลที่ผู้ใช้แก้ไขได้
export type ProductInput = Pick<
  Product,
  "sku" | "slug" | "name" | "nameEn" | "description" | "descriptionEn" | "price" | "stock" | "lowStockAt" | "imageUrl" | "isActive" | "categoryId" | "ccProductId"
> &
  ProductWeb;

type Result<T> = { ok: true; data: T } | { ok: false; message: string };

const SKU = /^[A-Za-z0-9][A-Za-z0-9._-]{1,39}$/;

// ตรวจและแปลงข้อมูลสินค้าจากฟอร์ม/คำขอ API
export function parseProductInput(body: Record<string, unknown>): Result<ProductInput> {
  const name = String(body.name ?? "").trim();
  const sku = String(body.sku ?? "").trim().toUpperCase();
  const description = String(body.description ?? "").trim();
  const nameEn = String(body.nameEn ?? "").trim();
  const descriptionEn = String(body.descriptionEn ?? "").trim();
  const imageUrl = String(body.imageUrl ?? "").trim();
  const price = Number(body.price);
  const stock = Number(body.stock);
  const lowStockAt = body.lowStockAt === undefined || body.lowStockAt === "" ? 5 : Number(body.lowStockAt);
  const categoryId =
    typeof body.categoryId === "string" && body.categoryId !== "" ? body.categoryId : null;
  const ccProductId =
    typeof body.ccProductId === "string" && body.ccProductId !== "" ? body.ccProductId.slice(0, 64) : null;

  if (!name) return { ok: false, message: "กรุณากรอกชื่อสินค้า" };
  if (name.length > 120) return { ok: false, message: "ชื่อสินค้ายาวเกิน 120 ตัวอักษร" };
  if (nameEn.length > 120) return { ok: false, message: "ชื่อสินค้า (English) ยาวเกิน 120 ตัวอักษร" };
  if (!SKU.test(sku))
    return { ok: false, message: "รหัสสินค้า (SKU) ต้องมี 2–40 ตัว ใช้ได้เฉพาะ A–Z, 0–9, จุด, ขีด และขีดล่าง" };
  if (body.price === "" || !Number.isFinite(price) || price < 0)
    return { ok: false, message: "ราคาต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป" };
  if (Math.abs(Math.round(price * 100) - price * 100) > 1e-6)
    return { ok: false, message: "ราคามีทศนิยมได้ไม่เกิน 2 ตำแหน่ง" };
  if (price > 9_999_999_999) return { ok: false, message: "ราคาสูงเกินไป" };
  if (body.stock === "" || !Number.isInteger(stock) || stock < 0)
    return { ok: false, message: "จำนวนสต็อกต้องเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป" };
  if (!Number.isInteger(lowStockAt) || lowStockAt < 0)
    return { ok: false, message: "จุดแจ้งเตือนใกล้หมดต้องเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป" };
  if (description.length > 2000) return { ok: false, message: "รายละเอียดยาวเกิน 2,000 ตัวอักษร" };
  if (descriptionEn.length > 2000) return { ok: false, message: "รายละเอียด (English) ยาวเกิน 2,000 ตัวอักษร" };
  if (imageUrl && !IMG_URL.test(imageUrl) && !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(imageUrl))
    return { ok: false, message: "รูปสินค้าต้องเป็นลิงก์ https:// หรือไฟล์ PNG, JPG, WebP" };
  if (imageUrl.startsWith("data:") && imageUrl.length > MAX_IMAGE_BYTES * 1.37 + 100)
    return { ok: false, message: "รูปสินค้าต้องไม่เกิน 1 MB" };

  const web = parseProductWeb(body);
  if (!web.ok) return web;
  const slug = parseSlug(body.slug, nameEn, name, sku);
  if (!slug.ok) return slug;

  return {
    ok: true,
    data: {
      ...web.data,
      slug: slug.slug,
      name,
      nameEn,
      sku,
      description,
      descriptionEn,
      price,
      stock,
      lowStockAt,
      imageUrl,
      isActive: body.isActive !== false,
      categoryId,
      ccProductId,
    },
  };
}

const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const optInt = (v: unknown) => (v === undefined || v === null || v === "" ? null : Number(v));

// ตรวจข้อมูลส่วนหน้าเว็บ (ฟิลด์ที่ไม่ได้ส่งมาใช้ค่าเริ่มต้น)
function parseProductWeb(body: Record<string, unknown>): Result<ProductWeb> {
  const condition = body.condition ?? WEB_DEFAULTS.condition;
  const availability = body.availability ?? WEB_DEFAULTS.availability;
  if (condition !== "new" && condition !== "used") return { ok: false, message: "สภาพสินค้าไม่ถูกต้อง" };
  if (availability !== "in_stock" && availability !== "enquire" && availability !== "out_of_stock")
    return { ok: false, message: "สถานะการจำหน่ายไม่ถูกต้อง" };
  const warrantyMonths = optInt(body.warrantyMonths);
  if (warrantyMonths !== null && (!Number.isInteger(warrantyMonths) || warrantyMonths < 0 || warrantyMonths > 240))
    return { ok: false, message: "ระยะประกันต้องเป็นจำนวนเดือน 0–240" };
  const manufactureYear = optInt(body.manufactureYear);
  if (manufactureYear !== null && (!Number.isInteger(manufactureYear) || manufactureYear < 1950 || manufactureYear > 2100))
    return { ok: false, message: "ปีผลิตต้องเป็นปี ค.ศ. เช่น 2015" };
  const sortOrder = body.sortOrder === undefined || body.sortOrder === "" ? 0 : Number(body.sortOrder);
  if (!Number.isInteger(sortOrder) || Math.abs(sortOrder) > 100000) return { ok: false, message: "ลำดับการแสดงต้องเป็นจำนวนเต็ม" };
  const rawGallery = Array.isArray(body.gallery) ? body.gallery : [];
  const gallery = rawGallery.map((g) => String(g ?? "").trim()).filter(Boolean);
  if (gallery.length > MAX_GALLERY) return { ok: false, message: `รูปเพิ่มเติมได้ไม่เกิน ${MAX_GALLERY} รูป` };
  if (gallery.some((g) => !IMG_URL.test(g))) return { ok: false, message: "รูปเพิ่มเติมต้องอัปโหลดผ่านหลังบ้านหรือเป็นลิงก์ https://" };
  return {
    ok: true,
    data: {
      brand: str(body.brand, 60),
      condition,
      conditionDetail: str(body.conditionDetail, 120),
      conditionDetailEn: str(body.conditionDetailEn, 120),
      availability,
      showPrice: body.showPrice === true,
      priceNote: str(body.priceNote, 200),
      priceNoteEn: str(body.priceNoteEn, 200),
      showStock: body.showStock === true,
      warrantyMonths,
      warrantyProvider: str(body.warrantyProvider, 120),
      warrantyTerms: str(body.warrantyTerms, 2000),
      warrantyTermsEn: str(body.warrantyTermsEn, 2000),
      manufactureYear,
      gallery,
      sortOrder,
    },
  };
}

export function parseCategoryInput(
  body: Record<string, unknown>
): Result<GroupInput> {
  return parseGroupInput(body, "กลุ่มสินค้า");
}

// กลุ่ม (สินค้า/บริการ/เนื้อหา) มีรูปแบบเดียวกัน: ชื่อ + คำอธิบาย 2 ภาษา
export type GroupInput = { name: string; slug: string; nameEn: string; description: string; descriptionEn: string };

export function parseGroupInput(body: Record<string, unknown>, label: string): Result<GroupInput> {
  const name = String(body.name ?? "").trim();
  const nameEn = String(body.nameEn ?? "").trim();
  const description = String(body.description ?? "").trim();
  const descriptionEn = String(body.descriptionEn ?? "").trim();
  if (!name) return { ok: false, message: `กรุณากรอกชื่อ${label}` };
  if (name.length > 60 || nameEn.length > 60) return { ok: false, message: "ชื่อกลุ่มยาวเกิน 60 ตัวอักษร" };
  if (description.length > 300 || descriptionEn.length > 300)
    return { ok: false, message: "คำอธิบายยาวเกิน 300 ตัวอักษร" };
  const slug = parseSlug(body.slug, nameEn, name);
  if (!slug.ok) return slug;
  return { ok: true, data: { name, slug: slug.slug, nameEn, description, descriptionEn } };
}

export const baht = (n: number) =>
  "฿" + n.toLocaleString("th-TH", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
