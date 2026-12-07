"use server";
import { requireControl } from "@/lib/control/session";
import { revalidatePath } from "next/cache";
import type { DocKind, DocStatus } from "@/lib/control/db";
import { prisma } from "@/lib/control/db";
import { s, n, d, r2, fail, ok, prismaError } from "./util";

const PREFIX: Record<DocKind, string> = {
  BILLING: "BL", TAX_INVOICE: "INV", RECEIPT: "RE", CASH_SALE: "CS", CREDIT_NOTE: "CN", DEBIT_NOTE: "DN",
  PURCHASE_ORDER: "PO", RECEIVING: "RI", EXPENSE: "EXP", WHT: "WT", PAYMENT_VOUCHER: "PV",
};
const SALES: DocKind[] = ["BILLING", "TAX_INVOICE", "RECEIPT", "CASH_SALE", "CREDIT_NOTE", "DEBIT_NOTE"];
const STATUSES: DocStatus[] = ["DRAFT", "PENDING", "AWAITING_APPROVAL", "APPROVED", "RECEIPT_ISSUED", "PAID", "RECEIVED", "ISSUED", "CANCELLED"];
const refresh = () => { revalidatePath("/control-company/docs", "layout"); revalidatePath("/control-company/overview"); revalidatePath("/control-company/jobs"); };

async function nextNumber(kind: DocKind, date: Date) {
  const prefix = `${PREFIX[kind]}${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
  const last = await prisma.document.findFirst({ where: { number: { startsWith: prefix } }, orderBy: { number: "desc" }, select: { number: true } });
  const seq = last ? Number(last.number.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(seq).padStart(4, "0")}`;
}

export async function saveDocument(kind: DocKind, fd: FormData) {
  await requireControl("edit");
  if (!(kind in PREFIX)) return fail("ชนิดเอกสารไม่ถูกต้อง");
  const id = s(fd, "id");
  const date = d(fd, "date");
  const partyId = s(fd, "partyId");
  const status = s(fd, "status") as DocStatus | null;
  const subtotal = n(fd, "subtotal");
  const vatRate = n(fd, "vatRate") ?? 7;
  if (!date) return fail("กรุณาเลือกวันที่");
  if (!partyId) return fail(SALES.includes(kind) ? "กรุณาเลือกลูกค้า" : "กรุณาเลือกผู้จำหน่าย / ผู้รับเงิน");
  if (!status || !STATUSES.includes(status)) return fail("สถานะไม่ถูกต้อง");
  if (subtotal == null || Number.isNaN(subtotal) || subtotal < 0) return fail("ยอดก่อน VAT ต้องเป็นตัวเลขไม่ติดลบ");
  if (kind === "EXPENSE" && !s(fd, "category")) return fail("กรุณาเลือกหมวดหมู่ค่าใช้จ่าย");
  const dueDate = d(fd, "dueDate");
  if (dueDate && dueDate < date) return fail("วันครบกำหนดต้องไม่ก่อนวันที่เอกสาร");

  const isSales = SALES.includes(kind);
  const party = isSales
    ? await prisma.customer.findUnique({ where: { id: partyId }, select: { name: true } })
    : await prisma.supplier.findUnique({ where: { id: partyId }, select: { name: true } });
  if (!party) return fail("ไม่พบผู้ติดต่อที่เลือก");

  const vat = r2((subtotal * vatRate) / 100);
  const number = s(fd, "number") ?? (id ? null : await nextNumber(kind, date));
  const description = s(fd, "description");
  const data = {
    kind, ...(number ? { number } : {}), date, dueDate, status, category: s(fd, "category"), refs: s(fd, "refs"), jobId: s(fd, "jobId"),
    customerId: isSales ? partyId : null, supplierId: isSales ? null : partyId, partyName: party.name,
    subtotal: r2(subtotal), vat, total: r2(subtotal + vat), note: description,
    paidAt: status === "PAID" ? date : null,
  };
  try {
    const doc = id
      ? await prisma.document.update({ where: { id }, data })
      : await prisma.document.create({ data: { ...data, number: number! } });
    // รายการเดียวจากช่อง "รายการ" (ใช้คำนวณยอดขายตามสินค้าในภาพรวม)
    await prisma.documentItem.deleteMany({ where: { documentId: doc.id } });
    if (description) {
      await prisma.documentItem.create({ data: { documentId: doc.id, lineNo: 1, description: description.split("\n")[0].slice(0, 200), qty: 1, unitPrice: r2(subtotal), amount: r2(subtotal) } });
    }
  } catch (e) { return prismaError(e, `เลขที่เอกสาร ${number} มีอยู่แล้ว`); }
  refresh();
  return ok();
}

export async function setDocumentStatus(id: string, status: string) {
  await requireControl("edit");
  if (!STATUSES.includes(status as DocStatus)) return fail("สถานะไม่ถูกต้อง");
  const doc = await prisma.document.findUnique({ where: { id }, select: { date: true, paidAt: true } });
  if (!doc) return fail("ไม่พบเอกสาร");
  await prisma.document.update({ where: { id }, data: { status: status as DocStatus, paidAt: status === "PAID" ? doc.paidAt ?? new Date() : null } });
  refresh();
  return ok();
}

export async function deleteDocument(id: string) {
  await requireControl("edit");
  try { await prisma.document.delete({ where: { id } }); } catch (e) { return prismaError(e); }
  refresh();
  return ok();
}

/** คัดลอกเป็นเอกสารใหม่ (เลขใหม่ วันที่วันนี้ สถานะเริ่มต้น) */
export async function duplicateDocument(id: string) {
  await requireControl("edit");
  const src = await prisma.document.findUnique({ where: { id }, include: { items: true } });
  if (!src) return fail("ไม่พบเอกสาร");
  const today = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
  const number = await nextNumber(src.kind, today);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id: _i, createdAt, updatedAt, items, number: _n, ...rest } = src;
  await prisma.document.create({
    data: {
      ...rest, number, date: today, paidAt: null, source: "COMPANY_CONTROL",
      status: SALES.includes(src.kind) ? "PENDING" : src.kind === "PURCHASE_ORDER" ? "AWAITING_APPROVAL" : "PENDING",
      // eslint-disable-next-line @typescript-eslint/no-unused-vars -- ตัด id / documentId ออกก่อนคัดลอกรายการ
      items: { create: items.map(({ id: _x, documentId: _d, ...it }) => it) },
    },
  });
  refresh();
  return ok(`สร้าง ${number} แล้ว`);
}

/** ใบกำกับภาษี → ออกใบเสร็จรับเงิน */
export async function issueReceipt(id: string) {
  await requireControl("edit");
  const inv = await prisma.document.findUnique({ where: { id } });
  if (!inv || inv.kind !== "TAX_INVOICE") return fail("ออกใบเสร็จได้จากใบกำกับภาษีเท่านั้น");
  if (inv.status === "RECEIPT_ISSUED" || inv.status === "PAID") return fail("ใบกำกับภาษีนี้ออกใบเสร็จแล้ว");
  const today = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
  const number = await nextNumber("RECEIPT", today);
  await prisma.$transaction([
    prisma.document.create({
      data: {
        kind: "RECEIPT", number, date: today, customerId: inv.customerId, partyName: inv.partyName, refs: inv.number, jobId: inv.jobId,
        subtotal: inv.subtotal, vat: inv.vat, total: inv.total, status: "PAID", paidAt: today,
      },
    }),
    prisma.document.update({ where: { id }, data: { status: "RECEIPT_ISSUED", refs: [inv.refs, number].filter(Boolean).join(" / ") } }),
  ]);
  refresh();
  return ok(`ออกใบเสร็จ ${number} แล้ว`);
}
