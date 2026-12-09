import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { hasPerm } from "@/lib/admin-auth";
import type { AdminUser as DbAdminUser } from "@/generated/prisma/client";
import { PRODUCTS_TAG } from "@/lib/site/products";
import { slugify } from "@/lib/slug";

// เชื่อมสต็อก: สินค้าบนเว็บ (products) ←→ สินค้าในระบบควบคุมบริษัท (cc_products) — ข้อมูลชุดเดียวกัน
// · ทุกสินค้าบนเว็บมี Part No. (สร้างให้อัตโนมัติจาก SKU) · Part No. ที่ "เผยแพร่ได้" มีสินค้าบนเว็บ (สร้างให้อัตโนมัติ)
// · ความลับทางการค้า (ราคาซื้อ ราคาที่เคยเสนอ Supplier จำนวนจอง หมายเหตุ) ไม่ถูกคัดลอกไปหน้าเว็บ
// สินค้าบนเว็บที่ผูก Part No. ไว้ → stock = พร้อมขาย (คงเหลือยืนยัน − จองแล้ว, ไม่มีรายการสต็อก = 0)
// อัปเดตทุกครั้งที่บันทึกสินค้าใน /control-company/inventory หรือบันทึกสินค้าในหลังบ้าน

type CcStock = { stockQty: number | null; reservedQty: number };

/** จำนวนพร้อมขาย */
export const readyQty = (c: CcStock) => (c.stockQty == null ? 0 : Math.max(0, c.stockQty - c.reservedQty));

/** สต็อกที่ควรเป็นของสินค้าบนเว็บที่ผูกกับ ccProductId (null = ไม่พบ) */
export async function linkedStock(ccProductId: string) {
  const c = await prisma.ccProduct.findUnique({ where: { id: ccProductId }, select: { stockQty: true, reservedQty: true } });
  return c ? readyQty(c) : null;
}

/** อัปเดตสต็อกของสินค้าบนเว็บที่ผูกกับ ccProductId แล้วล้าง cache หน้าเว็บ
 *  publishable = false → ปิดขายสินค้าบนเว็บที่ผูกอยู่ (ซ่อนจากหน้าเว็บ แต่ยังผูกไว้) */
export async function syncWebStock(ccProductId: string, publishable = true) {
  const stock = await linkedStock(ccProductId);
  if (stock == null) return;
  const a = await prisma.product.updateMany({ where: { ccProductId, stock: { not: stock } }, data: { stock } });
  const b = publishable ? { count: 0 } : await prisma.product.updateMany({ where: { ccProductId, isActive: true }, data: { isActive: false } });
  if (a.count || b.count) revalidateTag(PRODUCTS_TAG, { expire: 0 });
}

/** ตรวจก่อนบันทึกสินค้าบนเว็บที่ผูก Part No.: ต้องมีอยู่จริง และ "เผยแพร่ได้" ถ้าจะเปิดขาย → จำนวนพร้อมขาย */
export async function checkLink(ccProductId: string, isActive: boolean): Promise<{ stock: number } | { error: string }> {
  const c = await prisma.ccProduct.findUnique({ where: { id: ccProductId }, select: { stockQty: true, reservedQty: true, publishable: true, partNo: true } });
  if (!c) return { error: "ไม่พบ Part No. ที่เลือกในระบบควบคุมบริษัท" };
  if (!c.publishable && isActive)
    return { error: `Part No. ${c.partNo} ตั้งเป็น "เผยแพร่ไม่ได้" ในระบบควบคุมบริษัท — เปลี่ยนเป็นเผยแพร่ได้ก่อน หรือปิดขายสินค้านี้` };
  return { stock: readyQty(c) };
}

/** ตัวเลือก Part No. สำหรับผูกในหน้า /ab-admin/products
 *  ไม่ส่งหมายเหตุสต็อก (stockNote) — เป็นข้อมูลภายในของระบบควบคุมบริษัท */
export async function ccProductOptions() {
  const rows = await prisma.ccProduct.findMany({
    orderBy: { partNo: "asc" },
    select: { id: true, partNo: true, description: true, stockQty: true, reservedQty: true, publishable: true, webProduct: { select: { id: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    partNo: r.partNo,
    description: r.description,
    ready: readyQty(r),
    publishable: r.publishable,
    linkedProductId: r.webProduct?.id ?? null,
  }));
}
export type CcProductOption = Awaited<ReturnType<typeof ccProductOptions>>[number];

const SKU_OK = /^[A-Za-z0-9][A-Za-z0-9._-]{1,39}$/;

/** ผลของ ensureCcForWebProduct: linked = ผูกกับ Part No. เดิมที่ตรงกับ SKU, created = สร้าง Part No. ใหม่,
 *  skipped = ไม่มีสิทธิ์เขียนระบบควบคุมบริษัท (ไม่ได้ผูก), none = ไม่ต้องทำอะไร */
export type EnsureCcResult = "linked" | "created" | "skipped" | "none";

/** ข้อความแจ้งผู้ใช้เมื่อบันทึกสินค้าได้แต่ไม่ได้ผูก Part No. (ไม่มีสิทธิ์เขียนระบบควบคุมบริษัท) */
export const CC_SKIPPED =
  "บันทึกสินค้าแล้ว แต่ยังไม่ได้ผูก Part No. ในระบบควบคุมบริษัท เพราะไม่มีสิทธิ์เพิ่ม/แก้ไขระบบควบคุมบริษัท — ให้ผู้มีสิทธิ์บันทึกสินค้านี้อีกครั้งเพื่อผูกให้";

/**
 * สินค้าบนเว็บที่ยังไม่มี Part No. → ผูกกับ Part No. ที่ตรงกับ SKU หรือสร้าง Part No. ใหม่ (เผยแพร่ได้)
 * เป็นการเขียนข้อมูลในระบบควบคุมบริษัท (cc_products) → ผู้เรียกต้องส่งสิทธิ์ของผู้ใช้มา:
 * · ผูกกับ Part No. เดิม (แก้ publishable) ต้องมี "ระบบควบคุมบริษัท > แก้ไข"
 * · สร้าง Part No. ใหม่ ต้องมี "ระบบควบคุมบริษัท > เพิ่ม"
 */
export async function ensureCcForWebProduct(productId: string, allow: { create: boolean; edit: boolean }): Promise<EnsureCcResult> {
  if (!allow.create && !allow.edit) return "skipped";
  const p = await prisma.product.findUnique({ where: { id: productId } });
  if (!p || p.ccProductId) return "none";
  const same = await prisma.ccProduct.findFirst({
    where: { partNo: { equals: p.sku, mode: "insensitive" }, webProduct: null },
    select: { id: true },
  });
  if (same ? !allow.edit : !allow.create) return "skipped";
  const ccId =
    same?.id ??
    (
      await prisma.ccProduct.create({
        data: {
          partNo: p.sku,
          description: p.name,
          stockQty: p.stock, // คงเหลือยืนยันเริ่มต้น = สต็อกที่กรอกในหลังบ้าน
          condition: p.condition === "used" ? "Used" : "New",
          publishable: true,
        },
        select: { id: true },
      })
    ).id;
  await prisma.ccProduct.update({ where: { id: ccId }, data: { publishable: true } });
  await prisma.product.update({ where: { id: p.id }, data: { ccProductId: ccId } });
  await syncWebStock(ccId);
  return same ? "linked" : "created";
}

async function uniqueValue(base: string, taken: (v: string) => Promise<boolean>, max: number) {
  for (let i = 1; i < 100; i++) {
    const suffix = i === 1 ? "" : `-${i}`;
    const v = base.slice(0, max - suffix.length) + suffix;
    if (!(await taken(v))) return v;
  }
  return `${base.slice(0, max - 9)}-${Date.now().toString(36)}`;
}

/**
 * Part No. ที่ "เผยแพร่ได้" แต่ยังไม่มีสินค้าบนเว็บ → สร้างสินค้าบนเว็บให้
 * เปิดขายทันทีเฉพาะเมื่อผู้ทำ (actor) มีสิทธิ์ "สินค้า > เพิ่ม" ของเว็บไซต์ (B-N12)
 * ไม่ส่ง actor / ไม่มีสิทธิ์ → สร้างเป็น "ปิดขาย" (isActive: false) ให้ผู้มีสิทธิ์สินค้าตรวจแล้วเปิดเองที่หลังบ้าน › สินค้า
 * คัดลอกเฉพาะข้อมูลที่เปิดเผยได้: Part No. (เป็น SKU) รายละเอียด (เป็นชื่อ) และสภาพ
 * ไม่คัดลอก: ราคาซื้ออ้างอิง ราคาที่เคยเสนอ Supplier จำนวนจอง หมายเหตุสต็อก/ราคา
 * ราคาและจำนวนไม่แสดงบนเว็บ (ติดต่อสอบถาม) จนกว่าจะตั้งที่หลังบ้าน › สินค้า
 */
export async function ensureWebForCc(
  ccProductId: string,
  actor?: Pick<DbAdminUser, "role" | "permissions"> | null
) {
  const canPublish = actor ? hasPerm(actor, "products", "create") : false;
  const c = await prisma.ccProduct.findUnique({
    where: { id: ccProductId },
    select: { id: true, partNo: true, description: true, condition: true, publishable: true, stockQty: true, reservedQty: true, webProduct: { select: { id: true } } },
  });
  if (!c || !c.publishable || c.webProduct) return null;
  const skuBase = SKU_OK.test(c.partNo) ? c.partNo.toUpperCase() : c.partNo.toUpperCase().replace(/[^A-Z0-9._-]+/g, "-").replace(/^[^A-Z0-9]+/, "") || "PART";
  const sku = await uniqueValue(skuBase.length < 2 ? `${skuBase}-0` : skuBase, async (v) => !!(await prisma.product.findUnique({ where: { sku: v }, select: { id: true } })), 40);
  const slug = await uniqueValue(slugify(c.partNo) || "part", async (v) => !!(await prisma.product.findUnique({ where: { slug: v }, select: { id: true } })), 80);
  const ready = readyQty(c);
  const product = await prisma.product.create({
    data: {
      sku,
      slug,
      name: c.description.replace(/\s+/g, " ").trim().slice(0, 120) || c.partNo,
      price: 0,
      showPrice: false, // ราคาไม่แสดงบนเว็บ ("ติดต่อสอบถามราคา")
      showStock: false, // จำนวนไม่แสดงบนเว็บ ("สอบถามจำนวนกับทีมงาน")
      stock: ready,
      availability: ready > 0 ? "in_stock" : "enquire",
      condition: c.condition === "Used" || c.condition === "Refurbished" ? "used" : "new",
      conditionDetail: c.condition === "Refurbished" ? "Refurbished" : "",
      isActive: canPublish,
      ccProductId: c.id,
    },
    select: { id: true, name: true },
  });
  revalidateTag(PRODUCTS_TAG, { expire: 0 });
  return product;
}
