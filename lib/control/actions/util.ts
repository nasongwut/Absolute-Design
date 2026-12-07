// ตัวช่วยอ่านค่าจาก FormData (ใช้ใน server actions)
export const s = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
};
export const n = (fd: FormData, k: string) => {
  const v = s(fd, k);
  if (v == null) return null;
  const x = Number(v.replace(/,/g, ""));
  return Number.isFinite(x) ? x : NaN;
};
export const d = (fd: FormData, k: string) => {
  const v = s(fd, k);
  return v ? new Date(`${v}T00:00:00Z`) : null;
};
export const b = (fd: FormData, k: string) => !!s(fd, k);
export const r2 = (x: number) => Math.round(x * 100) / 100;
export const fail = (error: string) => ({ ok: false as const, error });
export const ok = (message?: string, redirect?: string) => ({ ok: true as const, message, redirect });
/** แปลง error ของ Prisma เป็นข้อความภาษาไทย */
export function prismaError(e: unknown, unique = "ข้อมูลนี้มีอยู่แล้ว") {
  const code = (e as { code?: string }).code;
  if (code === "P2002") return fail(unique);
  if (code === "P2003") return fail("ลบไม่ได้ เพราะมีข้อมูลอื่นอ้างถึงรายการนี้อยู่");
  if (code === "P2025") return fail("ไม่พบรายการนี้แล้ว อาจถูกลบไปก่อนหน้า");
  console.error(e);
  return fail("ทำรายการไม่สำเร็จ");
}
