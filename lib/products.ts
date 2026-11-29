// ชนิดข้อมูลและการตรวจสอบสินค้า/กลุ่มสินค้า ใช้ร่วมกันทั้งหน้าเว็บ (client) และ API (server)

export type Product = {
  id: string;
  sku: string;
  name: string;
  description: string;
  price: number; // บาท ทศนิยมไม่เกิน 2 ตำแหน่ง
  stock: number;
  lowStockAt: number; // stock <= ค่านี้ถือว่าใกล้หมด
  imageUrl: string; // URL หรือ data URL ของรูป ("" = ไม่มีรูป)
  isActive: boolean; // false = ปิดการขาย (ซ่อนจากหน้าร้าน)
  categoryId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Category = {
  id: string;
  name: string;
  description: string;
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
  "sku" | "name" | "description" | "price" | "stock" | "lowStockAt" | "imageUrl" | "isActive" | "categoryId"
>;

type Result<T> = { ok: true; data: T } | { ok: false; message: string };

const SKU = /^[A-Za-z0-9][A-Za-z0-9._-]{1,39}$/;

// ตรวจและแปลงข้อมูลสินค้าจากฟอร์ม/คำขอ API
export function parseProductInput(body: Record<string, unknown>): Result<ProductInput> {
  const name = String(body.name ?? "").trim();
  const sku = String(body.sku ?? "").trim().toUpperCase();
  const description = String(body.description ?? "").trim();
  const imageUrl = String(body.imageUrl ?? "").trim();
  const price = Number(body.price);
  const stock = Number(body.stock);
  const lowStockAt = body.lowStockAt === undefined || body.lowStockAt === "" ? 5 : Number(body.lowStockAt);
  const categoryId =
    typeof body.categoryId === "string" && body.categoryId !== "" ? body.categoryId : null;

  if (!name) return { ok: false, message: "กรุณากรอกชื่อสินค้า" };
  if (name.length > 120) return { ok: false, message: "ชื่อสินค้ายาวเกิน 120 ตัวอักษร" };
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
  if (imageUrl && !/^(https?:\/\/|data:image\/(png|jpeg|webp);base64,)/.test(imageUrl))
    return { ok: false, message: "รูปสินค้าต้องเป็นลิงก์ http(s) หรือไฟล์ PNG, JPG, WebP" };
  if (imageUrl.startsWith("data:") && imageUrl.length > MAX_IMAGE_BYTES * 1.37 + 100)
    return { ok: false, message: "รูปสินค้าต้องไม่เกิน 1 MB" };

  return {
    ok: true,
    data: {
      name,
      sku,
      description,
      price,
      stock,
      lowStockAt,
      imageUrl,
      isActive: body.isActive !== false,
      categoryId,
    },
  };
}

export function parseCategoryInput(
  body: Record<string, unknown>
): Result<Pick<Category, "name" | "description">> {
  const name = String(body.name ?? "").trim();
  const description = String(body.description ?? "").trim();
  if (!name) return { ok: false, message: "กรุณากรอกชื่อกลุ่มสินค้า" };
  if (name.length > 60) return { ok: false, message: "ชื่อกลุ่มยาวเกิน 60 ตัวอักษร" };
  if (description.length > 300) return { ok: false, message: "คำอธิบายยาวเกิน 300 ตัวอักษร" };
  return { ok: true, data: { name, description } };
}

export const baht = (n: number) =>
  "฿" + n.toLocaleString("th-TH", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
