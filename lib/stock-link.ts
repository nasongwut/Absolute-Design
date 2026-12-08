import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { PRODUCTS_TAG } from "@/lib/site/products";

// เชื่อมสต็อก: สินค้าบนเว็บ (products) ←→ สินค้าในระบบควบคุมบริษัท (cc_products)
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

/** ตัวเลือก Part No. สำหรับผูกในหน้า /ab-admin/products */
export async function ccProductOptions() {
  const rows = await prisma.ccProduct.findMany({
    orderBy: { partNo: "asc" },
    select: { id: true, partNo: true, description: true, stockQty: true, reservedQty: true, stockNote: true, publishable: true, webProduct: { select: { id: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    partNo: r.partNo,
    description: r.description,
    ready: readyQty(r),
    stockNote: r.stockNote ?? "",
    publishable: r.publishable,
    linkedProductId: r.webProduct?.id ?? null,
  }));
}
export type CcProductOption = Awaited<ReturnType<typeof ccProductOptions>>[number];
