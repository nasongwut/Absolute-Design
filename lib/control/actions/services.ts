"use server";
import { requireControl } from "@/lib/control/session";
import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import type { WarrantyStatus } from "@/lib/control/db";
import { prisma } from "@/lib/control/db";
import { s, d, fail, ok, prismaError } from "./util";

const W: WarrantyStatus[] = ["UNKNOWN", "IN_WARRANTY", "EXPIRED"];

async function nextNumber(date: Date) {
  const prefix = `SR${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}-`;
  const last = await prisma.serviceReport.findFirst({ where: { number: { startsWith: prefix } }, orderBy: { number: "desc" }, select: { number: true } });
  const seq = last ? Number(last.number.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(seq).padStart(3, "0")}`;
}

export async function saveServiceReport(fd: FormData) {
  const id = s(fd, "id");
  await requireControl(id ? "edit" : "create");
  const date = d(fd, "date");
  const customerId = s(fd, "customerId");
  const jobTitle = s(fd, "jobTitle");
  const warranty = (s(fd, "warranty") ?? "UNKNOWN") as WarrantyStatus;
  if (!date) return fail("กรุณาเลือกวันที่");
  if (!customerId) return fail("กรุณาเลือกลูกค้า");
  if (!jobTitle) return fail("กรุณากรอกงาน / เครื่องจักร / อะไหล่");
  if (!W.includes(warranty)) return fail("สถานะประกันไม่ถูกต้อง");
  const warrantyUntil = d(fd, "warrantyUntil");
  if (warranty === "IN_WARRANTY" && !warrantyUntil) return fail("กรุณาระบุวันที่สิ้นสุดประกัน");
  const number = s(fd, "number") ?? (id ? null : await nextNumber(date));
  const data = {
    ...(number ? { number } : {}), date, customerId, quotationId: s(fd, "quotationId"), jobTitle,
    partNo: s(fd, "partNo"), serialNo: s(fd, "serialNo"), problem: s(fd, "problem"), warranty, warrantyUntil,
  };
  try {
    if (id) await prisma.serviceReport.update({ where: { id }, data });
    else await prisma.serviceReport.create({ data: { ...data, number: number! } });
  } catch (e) { return prismaError(e, `เลข Report ${number} มีอยู่แล้ว`); }
  revalidatePath("/control-company/services");
  return ok();
}

export async function deleteServiceReport(id: string) {
  const me = await requireControl("delete");
  if (typeof id !== "string" || !/^[\w-]{1,64}$/.test(id)) return fail("ไม่พบรายการนี้");
  try {
    await prisma.file.updateMany({ where: { serviceReportId: id }, data: { serviceReportId: null } });
    const r = await prisma.serviceReport.delete({ where: { id }, select: { number: true } });
    await audit("control.service.delete", { actor: { id: me.id, email: me.email }, target: id, detail: { number: r.number } });
  } catch (e) { return prismaError(e); }
  revalidatePath("/control-company/services");
  return ok();
}

type Backup = { version: 1; serviceReports: { number: string; date: string; customerCode: string; quotationNumber?: string | null; jobTitle: string; partNo?: string | null; serialNo?: string | null; problem?: string | null; warranty: WarrantyStatus; warrantyUntil?: string | null }[] };

/** นำเข้าไฟล์สำรอง (JSON ที่ได้จากปุ่มสำรอง) — เลขซ้ำจะอัปเดตทับ */
export async function importServiceReports(fd: FormData) {
  // นำเข้า = สร้างรายการใหม่ และอัปเดตทับรายการเลขซ้ำ
  await requireControl("create");
  await requireControl("edit");
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return fail("กรุณาเลือกไฟล์สำรอง (.json)");
  let data: Backup;
  try { data = JSON.parse(await file.text()); } catch { return fail("ไฟล์ไม่ใช่ JSON ที่ถูกต้อง"); }
  if (data?.version !== 1 || !Array.isArray(data.serviceReports)) return fail("รูปแบบไฟล์สำรองไม่ถูกต้อง");
  const customers = new Map((await prisma.customer.findMany({ select: { id: true, code: true } })).map((c) => [c.code, c.id]));
  const quotations = new Map((await prisma.quotation.findMany({ select: { id: true, number: true } })).map((q) => [q.number, q.id]));
  let okCount = 0; const skipped: string[] = [];
  for (const r of data.serviceReports) {
    const customerId = customers.get(r.customerCode);
    if (!customerId || !r.number || !r.date || !r.jobTitle) { skipped.push(r.number ?? "?"); continue; }
    const row = {
      date: new Date(`${r.date}T00:00:00Z`), customerId, quotationId: r.quotationNumber ? quotations.get(r.quotationNumber) ?? null : null,
      jobTitle: r.jobTitle, partNo: r.partNo ?? null, serialNo: r.serialNo ?? null, problem: r.problem ?? null,
      warranty: W.includes(r.warranty) ? r.warranty : "UNKNOWN", warrantyUntil: r.warrantyUntil ? new Date(`${r.warrantyUntil}T00:00:00Z`) : null,
    };
    await prisma.serviceReport.upsert({ where: { number: r.number }, create: { number: r.number, ...row }, update: row });
    okCount++;
  }
  revalidatePath("/control-company/services");
  return ok(`นำเข้า ${okCount} รายการ${skipped.length ? ` · ข้าม ${skipped.length} รายการ (ไม่พบลูกค้า): ${skipped.slice(0, 5).join(", ")}` : ""}`);
}
