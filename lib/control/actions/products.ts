"use server";
import { controlUser, deniedMessage } from "@/lib/control/session";
import { getAdminWith } from "@/lib/admin-auth";
import { MAX_AMOUNT } from "@/lib/control/validate";
import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { prisma } from "@/lib/control/db";
import { s, n, fail, ok, prismaError } from "./util";
import { ensureWebForCc, syncWebStock } from "@/lib/stock-link";

// ensureWebForCc(ccId, { canPublish }) — ลายเซ็นใหม่ใน lib/stock-link.ts (อีกส่วนงานกำลังเพิ่ม)
// canPublish = false/ไม่ระบุ → สร้างสินค้าบนเว็บแบบปิดขาย (isActive = false)
// cast ไว้ให้ compile ได้กับลายเซ็นเดิม (อาร์กิวเมนต์ที่สองถูกเพิกเฉย) — ลบ cast ได้เมื่อ stock-link.ts รองรับแล้ว
const ensureWeb = ensureWebForCc as (ccProductId: string, opts?: { canPublish?: boolean }) => Promise<unknown>;
const isId = (v: unknown): v is string => typeof v === "string" && /^[\w-]{1,64}$/.test(v);

export async function saveProduct(fd: FormData) {
  const id = s(fd, "id");
  const level = id ? "edit" : "create";
  if (!(await controlUser(level))) return fail(deniedMessage(level));
  if (id && !isId(id)) return fail("ไม่พบสินค้านี้");
  const partNo = s(fd, "partNo");
  const description = s(fd, "description");
  if (!partNo) return fail("กรุณากรอก Part No.");
  if (!description) return fail("กรุณากรอกรายละเอียดสินค้า");
  const stockQty = n(fd, "stockQty"), reservedQty = n(fd, "reservedQty"), refCost = n(fd, "refCost"), lastQuotedPrice = n(fd, "lastQuotedPrice");
  if ([stockQty, reservedQty, refCost, lastQuotedPrice].some(Number.isNaN)) return fail("ช่องจำนวนและราคาต้องเป็นตัวเลข");
  if ([stockQty, reservedQty, refCost, lastQuotedPrice].some((x) => x != null && !Number.isFinite(x))) return fail("ช่องจำนวนและราคาต้องเป็นตัวเลข");
  if ((stockQty ?? 0) < 0 || (reservedQty ?? 0) < 0) return fail("จำนวนต้องไม่ติดลบ");
  if ((stockQty ?? 0) > 1_000_000_000 || (reservedQty ?? 0) > 1_000_000_000) return fail("จำนวนสูงเกินไป");
  if ((refCost ?? 0) < 0 || (lastQuotedPrice ?? 0) < 0) return fail("ราคาต้องไม่ติดลบ");
  if ((refCost ?? 0) > MAX_AMOUNT || (lastQuotedPrice ?? 0) > MAX_AMOUNT) return fail(`ราคาต้องไม่เกิน ${MAX_AMOUNT.toLocaleString()}`);
  if (stockQty != null && (reservedQty ?? 0) > stockQty) return fail("จำนวนจองต้องไม่เกินคงเหลือ");
  const data = {
    partNo, description, stockQty: stockQty == null ? null : Math.round(stockQty), stockNote: s(fd, "stockNote"),
    reservedQty: Math.round(reservedQty ?? 0), condition: s(fd, "condition"), refCost, refCostNote: s(fd, "refCostNote"),
    lastQuotedPrice, supplierId: s(fd, "supplierId"), publishable: s(fd, "publishable") === "yes",
  };
  try {
    const saved = id ? await prisma.product.update({ where: { id }, data }) : await prisma.product.create({ data });
    // ข้อมูลชุดเดียวกัน: เผยแพร่ได้ → มีสินค้าบนเว็บ (สร้างให้ถ้ายังไม่มี เฉพาะข้อมูลที่เปิดเผยได้)
    if (saved.publishable) {
      // เปิดขายบนเว็บทันทีได้เฉพาะผู้มีสิทธิ์ "สินค้า › เพิ่ม" ของหลังบ้าน (ไม่งั้นสร้างแบบปิดขายไว้ก่อน)
      const canPublish = (await getAdminWith("products", "create")) !== null;
      await ensureWeb(saved.id, { canPublish });
    }
    await syncWebStock(saved.id, saved.publishable); // สต็อกบนเว็บ = พร้อมขาย / ปิดขายถ้าเผยแพร่ไม่ได้
  } catch (e) {
    return prismaError(e, `Part No. ${partNo} มีอยู่แล้ว`);
  }
  revalidatePath("/control-company/inventory");
  return ok();
}

export async function deleteProduct(id: string) {
  const me = await controlUser("delete");
  if (!me) return fail(deniedMessage("delete"));
  if (!isId(id)) return fail("ไม่พบสินค้านี้");
  const web = await prisma.product.findUnique({ where: { id }, select: { webProduct: { select: { name: true } } } });
  if (web?.webProduct) return fail(`ลบไม่ได้ Part No. นี้เป็นสินค้าบนเว็บ "${web.webProduct.name}" — ลบที่หลังบ้าน › สินค้า ก่อน หรือตั้งเป็นเผยแพร่ไม่ได้`);
  const used = await prisma.quotationItem.count({ where: { productId: id } }) + await prisma.documentItem.count({ where: { productId: id } });
  if (used) return fail(`ลบไม่ได้ สินค้านี้ถูกใช้ในเอกสาร ${used} รายการ`);
  try {
    const p = await prisma.product.delete({ where: { id }, select: { partNo: true } });
    await audit("control.product.delete", { actor: { id: me.id, email: me.email }, target: id, detail: { partNo: p.partNo } });
  } catch (e) { return prismaError(e); }
  revalidatePath("/control-company/inventory");
  return ok();
}
