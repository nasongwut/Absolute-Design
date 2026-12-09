"use server";
import { controlUser, deniedMessage } from "@/lib/control/session";
import { WHT_RATES } from "@/lib/control/validate";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/control/db";
import { customerFolder, uploadToPath, deleteById } from "@/lib/control/graph";
import { UserFacingError, logInternal } from "@/lib/control/errors";
import { isJpeg, isPng, isWebp } from "@/lib/control/file-types";
import { audit } from "@/lib/audit";
import { s, n, b, fail, ok, prismaError } from "./util";

const LOGO_TYPES: Record<string, { ext: string; check: (b: Uint8Array) => boolean }> = {
  "image/png": { ext: "png", check: isPng },
  "image/jpeg": { ext: "jpg", check: isJpeg },
  "image/webp": { ext: "webp", check: isWebp },
};
const isId = (v: unknown): v is string => typeof v === "string" && /^[\w-]{1,64}$/.test(v);

export async function saveCustomer(fd: FormData) {
  const id = s(fd, "id");
  if (!(await controlUser(id ? "edit" : "create"))) return fail(deniedMessage(id ? "edit" : "create"));
  if (id && !isId(id)) return fail("ไม่พบลูกค้านี้");
  const name = s(fd, "name");
  if (!name) return fail("กรุณากรอกชื่อลูกค้า");
  const taxId = s(fd, "taxId")?.replace(/[\s-]/g, "") ?? null;
  if (taxId && !/^\d{13}$/.test(taxId)) return fail("TAX ID ต้องเป็นตัวเลข 13 หลัก");
  const postalCode = s(fd, "postalCode");
  if (postalCode && !/^\d{5}$/.test(postalCode)) return fail("รหัสไปรษณีย์ต้องเป็นตัวเลข 5 หลัก");
  const cycle = /^\d{1,2}(-\d{1,2})?$/;
  for (const k of ["billingCycle", "chequeCycle"]) {
    const v = s(fd, k);
    if (v && (!cycle.test(v) || v.split("-").some((x) => +x < 1 || +x > 31))) return fail("รอบวางบิล / รอบรับเช็คต้องเป็นวันที่ 1–31");
  }
  // โลโก้: รับเฉพาะรูปที่อัปโหลด (data:image/png|jpeg|webp;base64) — ไม่รับ URL ภายนอกใหม่ (ใช้ติดตาม IP ผู้เปิดดูได้)
  // ค่าเดิมที่ไม่ได้เปลี่ยน (เช่น /api/control-company/customers/<id>/logo?v=... หรือ URL ภายนอกเก่า) ส่งกลับมาได้ = คงโลโก้เดิม
  const logoIn = s(fd, "logoUrl");
  if (logoIn && logoIn.length > 400_000) return fail("รูปโลโก้ใหญ่เกินไป");
  const before = id ? await prisma.customer.findUnique({ where: { id }, select: { logoUrl: true } }) : null;
  if (id && !before) return fail("ไม่พบลูกค้านี้แล้ว อาจถูกลบไปก่อนหน้า");
  const logoUnchanged = !!logoIn && logoIn === before?.logoUrl;
  let logo: { mime: string; ext: string; buf: Buffer } | null = null;
  if (logoIn && !logoUnchanged) {
    const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(logoIn);
    if (!m) return fail("รูปแบบโลโก้ไม่ถูกต้อง — อัปโหลดไฟล์รูป PNG, JPG หรือ WebP");
    const type = LOGO_TYPES[m[1]];
    const buf = Buffer.from(m[2], "base64");
    if (!buf.length || !type.check(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength))) return fail("ไฟล์โลโก้ไม่ใช่รูป PNG, JPG หรือ WebP ที่ถูกต้อง");
    logo = { mime: m[1], ext: type.ext, buf };
  }
  const creditDays = n(fd, "creditDays");
  const whtRate = n(fd, "whtRate");
  if (Number.isNaN(creditDays) || Number.isNaN(whtRate)) return fail("Credit Term และ WHT ต้องเป็นตัวเลข");
  if (creditDays != null && (!Number.isInteger(creditDays) || creditDays < 0 || creditDays > 365)) return fail("Credit Term ต้องเป็นจำนวนวันเต็ม 0–365");
  if (whtRate != null && !(WHT_RATES as readonly number[]).includes(whtRate)) return fail(`WHT ต้องเป็น ${WHT_RATES.join(", ")} %`);
  const email = s(fd, "email");
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return fail("รูปแบบอีเมลไม่ถูกต้อง");

  const code = s(fd, "code") ?? (await computeNextCustomerCode());
  if (code.length > 30) return fail("Customer ID ยาวเกิน 30 ตัวอักษร");
  const data = {
    code, name, taxId, address: s(fd, "address"), creditDays,
    billingCycle: s(fd, "billingCycle"), chequeCycle: s(fd, "chequeCycle"), whtRate,
    contactName: s(fd, "contactName"), phone: s(fd, "phone"), email, pinned: b(fd, "pinned"),
    postalCode, note: s(fd, "note"), branch: s(fd, "branch"),
  };
  let saved: { id: string; logoUrl: string | null; logoDriveItemId: string | null };
  try {
    saved = id
      ? await prisma.customer.update({ where: { id }, data })
      : await prisma.customer.create({ data });
  } catch (e) {
    return prismaError(e, `รหัสลูกค้า ${code} มีอยู่แล้ว`);
  }

  // ---------- โลโก้ → ไฟล์ใน SharePoint/OneDrive (<Root path>/<path โลโก้ลูกค้า>/customer-{id}.{ext}) ----------
  // ตั้งชื่อจาก id ลูกค้า (ไม่ซ้ำ ไม่เปลี่ยน) — รหัสลูกค้าที่ทำความสะอาดแล้วอาจซ้ำกัน (เช่น "A/1" กับ "A_1") จนเขียนทับไฟล์ของลูกค้าอื่น
  try {
    if (logo) {
      const { mime, ext, buf } = logo;
      const item = await uploadToPath(`${await customerFolder()}/customer-${saved.id}.${ext}`, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, mime);
      if (saved.logoDriveItemId && saved.logoDriveItemId !== item.id) await deleteById(saved.logoDriveItemId).catch(() => {});
      await prisma.file.upsert({
        where: { driveItemId: item.id },
        create: { driveItemId: item.id, driveId: "customer-logo", name: item.name, mimeType: mime, size: BigInt(buf.length), webUrl: item.webUrl ?? null, spModifiedAt: new Date() },
        update: { name: item.name, mimeType: mime, size: BigInt(buf.length), spModifiedAt: new Date() },
      });
      await prisma.customer.update({ where: { id: saved.id }, data: { logoDriveItemId: item.id, logoUrl: `/api/control-company/customers/${saved.id}/logo?v=${Date.now()}` } });
    } else if (!logoIn && (saved.logoDriveItemId || saved.logoUrl)) {
      // กดลบรูป
      if (saved.logoDriveItemId) {
        await deleteById(saved.logoDriveItemId).catch(() => {});
        await prisma.file.deleteMany({ where: { driveItemId: saved.logoDriveItemId } });
      }
      await prisma.customer.update({ where: { id: saved.id }, data: { logoDriveItemId: null, logoUrl: null } });
    }
  } catch (e) {
    revalidatePath("/control-company/customers");
    if (e instanceof UserFacingError) return fail(`บันทึกข้อมูลลูกค้าแล้ว แต่บันทึกโลโก้ไม่สำเร็จ — ${e.message}`);
    const ref = logInternal("customer.logo", e);
    return fail(`บันทึกข้อมูลลูกค้าแล้ว แต่อัปโหลดโลโก้ไป SharePoint ไม่สำเร็จ — ตรวจการตั้งค่าที่หลังบ้าน › ตั้งค่าระบบ (รหัสอ้างอิง ${ref})`);
  }
  revalidatePath("/control-company/customers");
  return ok();
}

/** รหัสลูกค้าถัดไป (แสดงเป็นค่าเริ่มต้นในฟอร์มเพิ่มลูกค้า) — ต้องมีสิทธิ์ "เพิ่ม" */
export async function nextCustomerCode() {
  if (!(await controlUser("create"))) return "";
  return computeNextCustomerCode();
}

async function computeNextCustomerCode() {
  const all = await prisma.customer.findMany({ select: { code: true } });
  const max = all.reduce((m, c) => Math.max(m, Number(c.code.replace(/\D/g, "")) || 0), 0);
  return `C${String(max + 1).padStart(3, "0")}`;
}

export async function deleteCustomer(id: string) {
  const me = await controlUser("delete");
  if (!me) return fail(deniedMessage("delete"));
  if (!isId(id)) return fail("ไม่พบลูกค้านี้");
  const [q, j, sr, doc] = await Promise.all([
    prisma.quotation.count({ where: { customerId: id } }), prisma.job.count({ where: { customerId: id } }),
    prisma.serviceReport.count({ where: { customerId: id } }), prisma.document.count({ where: { customerId: id } }),
  ]);
  if (q + j + sr + doc > 0) return fail(`ลบไม่ได้ ลูกค้านี้มีใบเสนอราคา ${q} · งาน ${j} · Service Report ${sr} · เอกสาร ${doc} รายการ`);
  try {
    const c = await prisma.customer.delete({ where: { id } });
    await audit("control.customer.delete", { actor: { id: me.id, email: me.email }, target: id, detail: { code: c.code, name: c.name } });
    if (c.logoDriveItemId) {
      await deleteById(c.logoDriveItemId).catch(() => {});
      await prisma.file.deleteMany({ where: { driveItemId: c.logoDriveItemId } });
    }
  } catch (e) { return prismaError(e); }
  revalidatePath("/control-company/customers");
  return ok();
}

export async function togglePinCustomer(id: string) {
  if (!(await controlUser("edit"))) return fail(deniedMessage("edit"));
  if (!isId(id)) return fail("ไม่พบลูกค้า");
  const c = await prisma.customer.findUnique({ where: { id }, select: { pinned: true } });
  if (!c) return fail("ไม่พบลูกค้า");
  await prisma.customer.update({ where: { id }, data: { pinned: !c.pinned } });
  revalidatePath("/control-company/customers");
  revalidatePath("/control-company/quotations");
  return ok(c.pinned ? "เลิกปักหมุดแล้ว" : "ปักหมุดแล้ว");
}
