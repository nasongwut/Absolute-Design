"use server";
import { controlUser, deniedMessage } from "@/lib/control/session";
import { MAX_AMOUNT } from "@/lib/control/validate";
import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import type { JobStatus } from "@/lib/control/db";
import { prisma } from "@/lib/control/db";
import { s, n, d, fail, ok, prismaError } from "./util";

const STATUSES: JobStatus[] = ["WAITING_PO", "PO_RECEIVED", "IN_PROGRESS", "DELIVERED", "CUSTOMER_SIGNED", "CLOSED"];
const isId = (v: unknown): v is string => typeof v === "string" && /^[\w-]{1,64}$/.test(v);
const denied = (a: "create" | "edit" | "delete") => fail(deniedMessage(a));
const done = () => { revalidatePath("/control-company/jobs"); revalidatePath("/control-company/overview"); };

export async function saveJob(fd: FormData) {
  const id = s(fd, "id");
  if (!(await controlUser(id ? "edit" : "create"))) return denied(id ? "edit" : "create");
  if (id && !isId(id)) return fail("ไม่พบงานนี้");
  const title = s(fd, "title");
  const customerId = s(fd, "customerId");
  if (title && title.length > 500) return fail("ชื่องานยาวเกิน 500 ตัวอักษร");
  const status = s(fd, "status") as JobStatus | null;
  if (!title) return fail("กรุณากรอกชื่องาน");
  if (!customerId) return fail("กรุณาเลือกลูกค้า");
  if (!status || !STATUSES.includes(status)) return fail("สถานะไม่ถูกต้อง");
  const amount = n(fd, "amount");
  if (amount != null && !Number.isFinite(amount)) return fail("มูลค่างานต้องเป็นตัวเลข");
  if (amount != null && (amount < 0 || amount > MAX_AMOUNT)) return fail(`มูลค่างานต้องอยู่ระหว่าง 0 ถึง ${MAX_AMOUNT.toLocaleString()}`);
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
  if (!(await controlUser("edit"))) return denied("edit");
  if (!isId(id)) return fail("ไม่พบงานนี้");
  if (!STATUSES.includes(status as JobStatus)) return fail("สถานะไม่ถูกต้อง");
  try { await prisma.job.update({ where: { id }, data: { status: status as JobStatus } }); } catch (e) { return prismaError(e); }
  done();
  return ok();
}

export async function deleteJob(id: string) {
  const me = await controlUser("delete");
  if (!me) return denied("delete");
  if (!isId(id)) return fail("ไม่พบงานนี้");
  const docs = await prisma.document.count({ where: { jobId: id } });
  if (docs) return fail(`ลบไม่ได้ งานนี้มีเอกสารผูกอยู่ ${docs} รายการ`);
  try {
    const j = await prisma.job.delete({ where: { id }, select: { title: true, poNumber: true } });
    await audit("control.job.delete", { actor: { id: me.id, email: me.email }, target: id, detail: { title: j.title, poNumber: j.poNumber } });
  } catch (e) { return prismaError(e); }
  done();
  return ok();
}

export async function closeJob(id: string) {
  if (!(await controlUser("edit"))) return denied("edit");
  if (!isId(id)) return fail("ไม่พบงานนี้");
  try { await prisma.job.update({ where: { id }, data: { status: "CLOSED" } }); } catch (e) { return prismaError(e); }
  done();
  return ok("ปิดงานแล้ว");
}

/** ล้างงานทดลอง: งานที่ยังรอ PO ไม่มีเลข PO และไม่มีเอกสารผูก */
export async function purgeTrialJobs() {
  const me = await controlUser("delete");
  if (!me) return denied("delete");
  const r = await prisma.job.deleteMany({ where: { status: "WAITING_PO", poNumber: null, documents: { none: {} } } });
  await audit("control.job.purge", { actor: { id: me.id, email: me.email }, target: "jobs", detail: { deleted: r.count } });
  done();
  return ok(r.count ? `ลบงานทดลอง ${r.count} รายการแล้ว` : "ไม่มีงานทดลองให้ลบ");
}

/** ผูกเอกสารที่ยังไม่ได้ผูกงาน โดยจับคู่จากลูกค้าและยอดเงินใกล้เคียงมูลค่างาน */
export async function autoLinkDocuments() {
  if (!(await controlUser("edit"))) return denied("edit");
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
