// ตรวจข้อมูลที่ส่งเข้ามาใน server action ของระบบควบคุมบริษัท (เขียนเอง ไม่ใช้ไลบรารีเพิ่ม)
// ทุกฟังก์ชัน throw ValidationError (ข้อความภาษาไทยสำหรับผู้ใช้) เมื่อข้อมูลไม่ถูกต้อง

import { UserFacingError } from "@/lib/control/errors";

export class ValidationError extends UserFacingError {
  constructor(message: string) {
    super(message, 400);
  }
}

/** ยอดเงินสูงสุดที่รับได้ (คอลัมน์ Decimal(14,2) เก็บได้ถึง 999,999,999,999.99 — เผื่อผลคูณ/ผลรวม) */
export const MAX_AMOUNT = 9_999_999_999;
export const WHT_RATES = [0, 1, 2, 3, 5] as const;
export const VAT_RATES = [0, 7] as const;
export const MAX_ITEMS = 200;

const CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

/** id ของรายการ (cuid) */
export function idOf(v: unknown, label = "รหัสรายการ"): string {
  if (typeof v !== "string" || !/^[\w-]{1,64}$/.test(v)) throw new ValidationError(`${label}ไม่ถูกต้อง`);
  return v;
}
export function optId(v: unknown, label?: string): string | null {
  return v == null || v === "" ? null : idOf(v, label);
}

/** ข้อความ (ตัดช่องว่างหัวท้าย · ว่าง = null) ยาวไม่เกิน max */
export function optText(v: unknown, label: string, max: number): string | null {
  if (v == null) return null;
  if (typeof v !== "string") throw new ValidationError(`${label}ไม่ถูกต้อง`);
  const t = v.trim();
  if (!t) return null;
  if (t.length > max) throw new ValidationError(`${label}ยาวเกิน ${max.toLocaleString()} ตัวอักษร`);
  if (CONTROL_CHARS.test(t)) throw new ValidationError(`${label}มีอักขระที่ไม่อนุญาต`);
  return t;
}

/** ตัวเลขจำกัด (finite) อยู่ในช่วง [min, max] · integer = ต้องเป็นจำนวนเต็ม */
export function numberOf(v: unknown, label: string, o: { min?: number; max?: number; integer?: boolean } = {}): number {
  const x = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v.replace(/,/g, "")) : NaN;
  const min = o.min ?? 0;
  const max = o.max ?? MAX_AMOUNT;
  if (!Number.isFinite(x)) throw new ValidationError(`${label}ต้องเป็นตัวเลข`);
  if (o.integer && !Number.isInteger(x)) throw new ValidationError(`${label}ต้องเป็นจำนวนเต็ม`);
  if (x < min) throw new ValidationError(min === 0 ? `${label}ต้องไม่ติดลบ` : `${label}ต้องไม่น้อยกว่า ${min}`);
  if (x > max) throw new ValidationError(`${label}ต้องไม่เกิน ${max.toLocaleString()}`);
  return x;
}

/** ค่าต้องอยู่ในรายการที่อนุญาต */
export function oneOf<T extends string | number>(v: unknown, allowed: readonly T[], label: string): T {
  if (!allowed.includes(v as T)) throw new ValidationError(`${label}ไม่ถูกต้อง`);
  return v as T;
}

/** วันที่รูปแบบ yyyy-mm-dd ที่มีอยู่จริง → Date (UTC เที่ยงคืน) */
export function dateOf(v: unknown, label: string): Date {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new ValidationError(`${label}ไม่ถูกต้อง`);
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) throw new ValidationError(`${label}ไม่ถูกต้อง`);
  const y = d.getUTCFullYear();
  if (y < 1990 || y > 2200) throw new ValidationError(`${label}อยู่นอกช่วงที่รับได้ (ใช้ปี ค.ศ.)`);
  return d;
}
export function optDate(v: unknown, label: string): Date | null {
  return v == null || v === "" ? null : dateOf(typeof v === "string" ? v.trim() : v, label);
}

/** ค่าจาก FormData (string หรือ null) */
export const field = (fd: FormData, k: string): string | null => {
  const v = fd.get(k);
  return typeof v === "string" ? v : null;
};
