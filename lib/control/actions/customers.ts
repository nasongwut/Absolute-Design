"use server";
import { requireControl } from "@/lib/control/session";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/control/db";
import { customerFolder, uploadToPath, deleteById } from "@/lib/control/graph";
import { s, n, b, fail, ok, prismaError } from "./util";

export async function saveCustomer(fd: FormData) {
  await requireControl("edit");
  const id = s(fd, "id");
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
  const logoIn = s(fd, "logoUrl");
  if (logoIn && logoIn.length > 400_000) return fail("รูปโลโก้ใหญ่เกินไป");
  if (logoIn && !/^(data:image\/(png|jpeg|webp);base64,|\/api\/customers\/|https?:\/\/)/.test(logoIn)) return fail("รูปแบบโลโก้ไม่ถูกต้อง");
  const creditDays = n(fd, "creditDays");
  const whtRate = n(fd, "whtRate");
  if (Number.isNaN(creditDays) || Number.isNaN(whtRate)) return fail("Credit Term และ WHT ต้องเป็นตัวเลข");
  const email = s(fd, "email");
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return fail("รูปแบบอีเมลไม่ถูกต้อง");

  const code = s(fd, "code") ?? (await nextCustomerCode());
  const data = {
    code, name, taxId, address: s(fd, "address"), creditDays: creditDays == null ? null : Math.round(creditDays),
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

  // ---------- โลโก้ → ไฟล์ใน SharePoint/OneDrive (<Root path>/<path โลโก้ลูกค้า>/{code}.jpg) ----------
  try {
    if (logoIn?.startsWith("data:")) {
      const [head, b64] = logoIn.split(",");
      const mime = head.slice(5, head.indexOf(";"));
      const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
      const buf = Buffer.from(b64, "base64");
      const safeCode = code.replace(/[^\w.-]/g, "_");
      const item = await uploadToPath(`${await customerFolder()}/${safeCode}.${ext}`, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, mime);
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
    } else if (logoIn && /^https?:\/\//.test(logoIn) && logoIn !== saved.logoUrl) {
      await prisma.customer.update({ where: { id: saved.id }, data: { logoUrl: logoIn, logoDriveItemId: null } });
    }
  } catch (e) {
    console.error(e);
    revalidatePath("/control-company/customers");
    return fail("บันทึกข้อมูลลูกค้าแล้ว แต่อัปโหลดโลโก้ไป SharePoint ไม่สำเร็จ — ตรวจการตั้งค่า SHAREPOINT_* ใน .env");
  }
  revalidatePath("/control-company/customers");
  return ok();
}

export async function nextCustomerCode() {
  await requireControl("edit");
  const all = await prisma.customer.findMany({ select: { code: true } });
  const max = all.reduce((m, c) => Math.max(m, Number(c.code.replace(/\D/g, "")) || 0), 0);
  return `C${String(max + 1).padStart(3, "0")}`;
}

export async function deleteCustomer(id: string) {
  await requireControl("edit");
  const [q, j, sr, doc] = await Promise.all([
    prisma.quotation.count({ where: { customerId: id } }), prisma.job.count({ where: { customerId: id } }),
    prisma.serviceReport.count({ where: { customerId: id } }), prisma.document.count({ where: { customerId: id } }),
  ]);
  if (q + j + sr + doc > 0) return fail(`ลบไม่ได้ ลูกค้านี้มีใบเสนอราคา ${q} · งาน ${j} · Service Report ${sr} · เอกสาร ${doc} รายการ`);
  try {
    const c = await prisma.customer.delete({ where: { id } });
    if (c.logoDriveItemId) {
      await deleteById(c.logoDriveItemId).catch(() => {});
      await prisma.file.deleteMany({ where: { driveItemId: c.logoDriveItemId } });
    }
  } catch (e) { return prismaError(e); }
  revalidatePath("/control-company/customers");
  return ok();
}

export async function togglePinCustomer(id: string) {
  await requireControl("edit");
  const c = await prisma.customer.findUnique({ where: { id }, select: { pinned: true } });
  if (!c) return fail("ไม่พบลูกค้า");
  await prisma.customer.update({ where: { id }, data: { pinned: !c.pinned } });
  revalidatePath("/control-company/customers");
  revalidatePath("/control-company/quotations");
  return ok(c.pinned ? "เลิกปักหมุดแล้ว" : "ปักหมุดแล้ว");
}
