"use server";
import { requireControl } from "@/lib/control/session";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/control/db";
import { s, n, fail, ok, prismaError } from "./util";
import { syncWebStock } from "@/lib/stock-link";

export async function saveProduct(fd: FormData) {
  await requireControl("edit");
  const id = s(fd, "id");
  const partNo = s(fd, "partNo");
  const description = s(fd, "description");
  if (!partNo) return fail("กรุณากรอก Part No.");
  if (!description) return fail("กรุณากรอกรายละเอียดสินค้า");
  const stockQty = n(fd, "stockQty"), reservedQty = n(fd, "reservedQty"), refCost = n(fd, "refCost"), lastQuotedPrice = n(fd, "lastQuotedPrice");
  if ([stockQty, reservedQty, refCost, lastQuotedPrice].some(Number.isNaN)) return fail("ช่องจำนวนและราคาต้องเป็นตัวเลข");
  if ((stockQty ?? 0) < 0 || (reservedQty ?? 0) < 0) return fail("จำนวนต้องไม่ติดลบ");
  if (stockQty != null && (reservedQty ?? 0) > stockQty) return fail("จำนวนจองต้องไม่เกินคงเหลือ");
  const data = {
    partNo, description, stockQty: stockQty == null ? null : Math.round(stockQty), stockNote: s(fd, "stockNote"),
    reservedQty: Math.round(reservedQty ?? 0), condition: s(fd, "condition"), refCost, refCostNote: s(fd, "refCostNote"),
    lastQuotedPrice, supplierId: s(fd, "supplierId"), publishable: s(fd, "publishable") === "yes",
  };
  try {
    const saved = id ? await prisma.product.update({ where: { id }, data }) : await prisma.product.create({ data });
    await syncWebStock(saved.id, saved.publishable); // สินค้าบนเว็บที่ผูก Part No. นี้ → สต็อกตาม "พร้อมขาย" / ปิดขายถ้าเผยแพร่ไม่ได้
  } catch (e) {
    return prismaError(e, `Part No. ${partNo} มีอยู่แล้ว`);
  }
  revalidatePath("/control-company/inventory");
  return ok();
}

export async function deleteProduct(id: string) {
  await requireControl("edit");
  const used = await prisma.quotationItem.count({ where: { productId: id } }) + await prisma.documentItem.count({ where: { productId: id } });
  if (used) return fail(`ลบไม่ได้ สินค้านี้ถูกใช้ในเอกสาร ${used} รายการ`);
  try { await prisma.product.delete({ where: { id } }); } catch (e) { return prismaError(e); }
  revalidatePath("/control-company/inventory");
  return ok();
}
