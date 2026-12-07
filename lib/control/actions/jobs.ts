"use server";
import { requireControl } from "@/lib/control/session";
import { revalidatePath } from "next/cache";
import type { JobStatus } from "@/lib/control/db";
import { prisma } from "@/lib/control/db";
import { s, n, d, fail, ok, prismaError } from "./util";

const STATUSES: JobStatus[] = ["WAITING_PO", "PO_RECEIVED", "IN_PROGRESS", "DELIVERED", "CUSTOMER_SIGNED", "CLOSED"];
const done = () => { revalidatePath("/control-company/jobs"); revalidatePath("/control-company/overview"); };

export async function saveJob(fd: FormData) {
  await requireControl("edit");
  const id = s(fd, "id");
  const title = s(fd, "title");
  const customerId = s(fd, "customerId");
  const status = s(fd, "status") as JobStatus | null;
  if (!title) return fail("กรุณากรอกชื่องาน");
  if (!customerId) return fail("กรุณาเลือกลูกค้า");
  if (!status || !STATUSES.includes(status)) return fail("สถานะไม่ถูกต้อง");
  const amount = n(fd, "amount");
  if (Number.isNaN(amount)) return fail("มูลค่างานต้องเป็นตัวเลข");
  const data = {
    title, customerId, status, quotationId: s(fd, "quotationId"), poNumber: s(fd, "poNumber"), poDate: d(fd, "poDate"),
    shipDate: d(fd, "shipDate"), deliveredAt: d(fd, "deliveredAt"), amount,
  };
  try {
    if (id) await prisma.job.update({ where: { id }, data });
    else await prisma.job.create({ data });
  } catch (e) { return prismaError(e); }
  done();
  return ok();
}

export async function updateJobStatus(id: string, status: string) {
  await requireControl("edit");
  if (!STATUSES.includes(status as JobStatus)) return fail("สถานะไม่ถูกต้อง");
  try { await prisma.job.update({ where: { id }, data: { status: status as JobStatus } }); } catch (e) { return prismaError(e); }
  done();
  return ok();
}

export async function deleteJob(id: string) {
  await requireControl("edit");
  const docs = await prisma.document.count({ where: { jobId: id } });
  if (docs) return fail(`ลบไม่ได้ งานนี้มีเอกสารผูกอยู่ ${docs} รายการ`);
  try { await prisma.job.delete({ where: { id } }); } catch (e) { return prismaError(e); }
  done();
  return ok();
}

export async function closeJob(id: string) {
  await requireControl("edit");
  try { await prisma.job.update({ where: { id }, data: { status: "CLOSED" } }); } catch (e) { return prismaError(e); }
  done();
  return ok("ปิดงานแล้ว");
}

/** ล้างงานทดลอง: งานที่ยังรอ PO ไม่มีเลข PO และไม่มีเอกสารผูก */
export async function purgeTrialJobs() {
  await requireControl("edit");
  const r = await prisma.job.deleteMany({ where: { status: "WAITING_PO", poNumber: null, documents: { none: {} } } });
  done();
  return ok(r.count ? `ลบงานทดลอง ${r.count} รายการแล้ว` : "ไม่มีงานทดลองให้ลบ");
}

/** ผูกเอกสารที่ยังไม่ได้ผูกงาน โดยจับคู่จากลูกค้าและยอดเงินใกล้เคียงมูลค่างาน */
export async function autoLinkDocuments() {
  await requireControl("edit");
  const jobs = await prisma.job.findMany({ where: { amount: { not: null } }, select: { id: true, customerId: true, amount: true } });
  let linked = 0;
  for (const j of jobs) {
    const amt = Number(j.amount);
    const r = await prisma.document.updateMany({
      where: { jobId: null, customerId: j.customerId, kind: { in: ["TAX_INVOICE", "BILLING", "RECEIPT"] }, subtotal: { gte: amt - 1, lte: amt + 1 } },
      data: { jobId: j.id },
    });
    linked += r.count;
  }
  done();
  return ok(linked ? `ผูกเอกสารกับงานแล้ว ${linked} รายการ` : "ไม่พบเอกสารที่จับคู่กับงานได้");
}
