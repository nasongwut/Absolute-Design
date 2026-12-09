"use server";
import { controlUser, deniedMessage } from "@/lib/control/session";
import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import type { ControlDb, WarrantyStatus } from "@/lib/control/db";
import { prisma } from "@/lib/control/db";
import { UserFacingError } from "@/lib/control/errors";
import { dateOf, field, optDate, optId, optText } from "@/lib/control/validate";
import { fail, ok, prismaError } from "./util";

const W: WarrantyStatus[] = ["UNKNOWN", "IN_WARRANTY", "EXPIRED"];
const NUMBER_RE = /^[\w./-]{1,40}$/;
const MAX_IMPORT_ROWS = 5000;
const MAX_IMPORT_BYTES = 10 * 1024 * 1024;

async function nextNumber(date: Date, db: Pick<ControlDb, "serviceReport"> = prisma) {
  const prefix = `SR${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}-`;
  const last = await db.serviceReport.findFirst({ where: { number: { startsWith: prefix } }, orderBy: { number: "desc" }, select: { number: true } });
  const seq = last ? Number(last.number.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(seq).padStart(3, "0")}`;
}

/** ช่องข้อความของ Service Report (ใช้ทั้งฟอร์มและไฟล์นำเข้า) — throw UserFacingError ถ้าไม่ถูกต้อง */
function reportText(v: { jobTitle: unknown; partNo: unknown; serialNo: unknown; problem: unknown }, prefix = "") {
  return {
    jobTitle: optText(v.jobTitle, `${prefix}งาน / เครื่องจักร / อะไหล่`, 500),
    partNo: optText(v.partNo, `${prefix}Part No.`, 100),
    serialNo: optText(v.serialNo, `${prefix}Serial No.`, 100),
    problem: optText(v.problem, `${prefix}ปัญหา`, 5000),
  };
}

export async function saveServiceReport(fd: FormData) {
  const rawId = field(fd, "id");
  const level = rawId ? "edit" : "create";
  if (!(await controlUser(level))) return fail(deniedMessage(level));
  let input;
  try {
    const id = optId(rawId, "Service Report");
    const dateRaw = field(fd, "date")?.trim();
    if (!dateRaw) return fail("กรุณาเลือกวันที่");
    const customerId = optId(field(fd, "customerId")?.trim(), "ลูกค้า");
    if (!customerId) return fail("กรุณาเลือกลูกค้า");
    input = {
      id, customerId,
      date: dateOf(dateRaw, "วันที่"),
      quotationId: optId(field(fd, "quotationId")?.trim(), "ใบเสนอราคา"),
      warranty: field(fd, "warranty")?.trim() || "UNKNOWN",
      warrantyUntil: optDate(field(fd, "warrantyUntil")?.trim(), "วันที่สิ้นสุดประกัน"),
      number: optText(field(fd, "number"), "เลข Report", 40),
      ...reportText({ jobTitle: field(fd, "jobTitle"), partNo: field(fd, "partNo"), serialNo: field(fd, "serialNo"), problem: field(fd, "problem") }),
    };
  } catch (e) {
    if (e instanceof UserFacingError) return fail(e.message);
    return prismaError(e);
  }
  const { id, date, customerId, quotationId, jobTitle, warrantyUntil } = input;
  if (!jobTitle) return fail("กรุณากรอกงาน / เครื่องจักร / อะไหล่");
  const warranty = input.warranty as WarrantyStatus;
  if (!W.includes(warranty)) return fail("สถานะประกันไม่ถูกต้อง");
  if (warranty === "IN_WARRANTY" && !warrantyUntil) return fail("กรุณาระบุวันที่สิ้นสุดประกัน");
  if (input.number && !NUMBER_RE.test(input.number)) return fail("เลข Report ไม่ถูกต้อง");
  const number = input.number ?? (id ? null : await nextNumber(date));
  const data = {
    ...(number ? { number } : {}), date, customerId, quotationId, jobTitle,
    partNo: input.partNo, serialNo: input.serialNo, problem: input.problem, warranty, warrantyUntil,
  };
  try {
    if (id) await prisma.serviceReport.update({ where: { id }, data });
    else await prisma.serviceReport.create({ data: { ...data, number: number! } });
  } catch (e) { return prismaError(e, `เลข Report ${number} มีอยู่แล้ว`); }
  revalidatePath("/control-company/services");
  return ok();
}

export async function deleteServiceReport(id: string) {
  const me = await controlUser("delete");
  if (!me) return fail(deniedMessage("delete"));
  if (typeof id !== "string" || !/^[\w-]{1,64}$/.test(id)) return fail("ไม่พบรายการนี้");
  try {
    await prisma.file.updateMany({ where: { serviceReportId: id }, data: { serviceReportId: null } });
    const r = await prisma.serviceReport.delete({ where: { id }, select: { number: true } });
    await audit("control.service.delete", { actor: { id: me.id, email: me.email }, target: id, detail: { number: r.number } });
  } catch (e) { return prismaError(e); }
  revalidatePath("/control-company/services");
  return ok();
}

/** นำเข้าไฟล์สำรอง (JSON ที่ได้จากปุ่มสำรอง) — เลขซ้ำจะอัปเดตทับ
 *  ตรวจทุกแถวก่อน แล้วบันทึกใน transaction เดียว (สำเร็จทั้งหมด หรือไม่บันทึกเลย) */
export async function importServiceReports(fd: FormData) {
  // นำเข้า = สร้างรายการใหม่ และอัปเดตทับรายการเลขซ้ำ
  if (!(await controlUser("create"))) return fail(deniedMessage("create"));
  if (!(await controlUser("edit"))) return fail(deniedMessage("edit"));
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return fail("กรุณาเลือกไฟล์สำรอง (.json)");
  if (file.size > MAX_IMPORT_BYTES) return fail("ไฟล์สำรองใหญ่เกิน 10 MB");
  let data: unknown;
  try { data = JSON.parse(await file.text()); } catch { return fail("ไฟล์ไม่ใช่ JSON ที่ถูกต้อง"); }
  const backup = data as { version?: unknown; serviceReports?: unknown } | null;
  if (!backup || typeof backup !== "object" || backup.version !== 1 || !Array.isArray(backup.serviceReports)) return fail("รูปแบบไฟล์สำรองไม่ถูกต้อง");
  const list: unknown[] = backup.serviceReports;
  if (list.length > MAX_IMPORT_ROWS) return fail(`ไฟล์สำรองมีมากกว่า ${MAX_IMPORT_ROWS.toLocaleString()} รายการ`);

  const customers = new Map((await prisma.customer.findMany({ select: { id: true, code: true } })).map((c) => [c.code, c.id]));
  const quotations = new Map((await prisma.quotation.findMany({ select: { id: true, number: true } })).map((q) => [q.number, q.id]));

  // ตรวจทุกแถวก่อน — ผิดแถวเดียวไม่บันทึกอะไรเลย (แจ้งเลขแถว)
  type Row = { number: string; date: Date; customerId: string; quotationId: string | null; jobTitle: string; partNo: string | null; serialNo: string | null; problem: string | null; warranty: WarrantyStatus; warrantyUntil: Date | null };
  const rows: Row[] = [];
  const seen = new Set<string>();
  const skipped: string[] = [];
  for (let i = 0; i < list.length; i++) {
    const at = `แถวที่ ${i + 1}: `;
    const raw = list[i];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return fail(`${at}ข้อมูลไม่ถูกต้อง`);
    const r = raw as Record<string, unknown>;
    try {
      if (typeof r.number !== "string" || !NUMBER_RE.test(r.number.trim())) throw new UserFacingError(`${at}เลข Report ไม่ถูกต้อง`);
      const number = r.number.trim();
      if (seen.has(number)) throw new UserFacingError(`${at}เลข Report ${number} ซ้ำในไฟล์`);
      seen.add(number);
      if (typeof r.customerCode !== "string" || !r.customerCode.trim()) throw new UserFacingError(`${at}ไม่มีรหัสลูกค้า`);
      const date = dateOf(r.date, `${at}วันที่`);
      const text = reportText({ jobTitle: r.jobTitle, partNo: r.partNo, serialNo: r.serialNo, problem: r.problem }, at);
      if (!text.jobTitle) throw new UserFacingError(`${at}ไม่มีงาน / เครื่องจักร / อะไหล่`);
      if (r.quotationNumber != null && typeof r.quotationNumber !== "string") throw new UserFacingError(`${at}เลขใบเสนอราคาไม่ถูกต้อง`);
      if (r.warranty != null && typeof r.warranty !== "string") throw new UserFacingError(`${at}สถานะประกันไม่ถูกต้อง`);
      const customerId = customers.get(r.customerCode.trim());
      if (!customerId) { skipped.push(number); continue; } // ไม่พบลูกค้า → ข้าม (พฤติกรรมเดิม)
      rows.push({
        number, date, customerId, quotationId: r.quotationNumber ? quotations.get(r.quotationNumber) ?? null : null,
        jobTitle: text.jobTitle, partNo: text.partNo, serialNo: text.serialNo, problem: text.problem,
        warranty: W.includes(r.warranty as WarrantyStatus) ? (r.warranty as WarrantyStatus) : "UNKNOWN",
        warrantyUntil: optDate(r.warrantyUntil, `${at}วันที่สิ้นสุดประกัน`),
      });
    } catch (e) {
      if (e instanceof UserFacingError) return fail(e.message.startsWith(at) ? e.message : `${at}${e.message}`);
      throw e;
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      for (const { number, ...row } of rows) {
        await tx.serviceReport.upsert({ where: { number }, create: { number, ...row }, update: row });
      }
    }, { timeout: 120_000 });
  } catch (e) {
    return prismaError(e, "เลข Report ซ้ำกับรายการที่บันทึกพร้อมกัน — กรุณาลองใหม่");
  }
  revalidatePath("/control-company/services");
  return ok(`นำเข้า ${rows.length} รายการ${skipped.length ? ` · ข้าม ${skipped.length} รายการ (ไม่พบลูกค้า): ${skipped.slice(0, 5).join(", ")}` : ""}`);
}
