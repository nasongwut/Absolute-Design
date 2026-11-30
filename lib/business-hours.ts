// เวลาทำการ 7 วัน เรียง จันทร์ → อาทิตย์
// ใช้ร่วมกันทั้งหน้าตั้งค่าบริษัท (client) และ API (server)

export const DAYS = [
  "จันทร์",
  "อังคาร",
  "พุธ",
  "พฤหัสบดี",
  "ศุกร์",
  "เสาร์",
  "อาทิตย์",
] as const;

export type DayHours = { open: boolean; from: string; to: string };

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

// ค่าเริ่มต้น: จันทร์–ศุกร์ 09:00–18:00, เสาร์–อาทิตย์ ปิด
export function defaultHours(): DayHours[] {
  return DAYS.map((_, i) => ({ open: i < 5, from: "09:00", to: "18:00" }));
}

// คืนข้อความ error ถ้าข้อมูลไม่ถูกต้อง, คืน null ถ้าถูกต้อง
export function validateHours(hours: unknown): string | null {
  if (!Array.isArray(hours) || hours.length !== DAYS.length)
    return "ข้อมูลเวลาทำการไม่ครบ 7 วัน";
  for (let i = 0; i < DAYS.length; i++) {
    const d = hours[i] as Partial<DayHours> | null;
    if (!d || typeof d !== "object" || typeof d.open !== "boolean")
      return `ข้อมูลเวลาทำการวัน${DAYS[i]}ไม่ถูกต้อง`;
    if (!d.open) continue;
    if (typeof d.from !== "string" || !TIME.test(d.from) || typeof d.to !== "string" || !TIME.test(d.to))
      return `กรุณากรอกเวลาเปิด–ปิดของวัน${DAYS[i]}ให้ถูกต้อง (เช่น 09:00)`;
    if (d.from >= d.to) return `เวลาปิดของวัน${DAYS[i]}ต้องหลังเวลาเปิด`;
  }
  return null;
}

// แปลงข้อมูลจากภายนอกให้อยู่ในรูปแบบที่ถูกต้องเสมอ (ค่าที่ผิดใช้ค่าเริ่มต้นแทน)
export function sanitizeHours(hours: unknown): DayHours[] {
  const base = defaultHours();
  if (!Array.isArray(hours)) return base;
  return base.map((def, i) => {
    const d = (hours[i] ?? {}) as Partial<DayHours>;
    return {
      open: typeof d.open === "boolean" ? d.open : def.open,
      from: typeof d.from === "string" && TIME.test(d.from) ? d.from : def.from,
      to: typeof d.to === "string" && TIME.test(d.to) ? d.to : def.to,
    };
  });
}

export const DAYS_EN = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export const dayNames = (locale: "th" | "en" = "th") => (locale === "en" ? DAYS_EN : DAYS);

// สรุปเป็นข้อความสั้น ๆ รวมวันติดกันที่เวลาเหมือนกัน เช่น
// th: ["จันทร์–ศุกร์ 09:00–18:00 น.", "เสาร์–อาทิตย์ ปิดทำการ"]
// en: ["Monday–Friday 09:00–18:00", "Saturday–Sunday Closed"]
export function summarizeHours(hours: DayHours[], locale: "th" | "en" = "th"): string[] {
  const names = dayNames(locale);
  const label = (d: DayHours) =>
    d.open ? `${d.from}–${d.to}${locale === "th" ? " น." : ""}` : locale === "th" ? "ปิดทำการ" : "Closed";
  const lines: string[] = [];
  let start = 0;
  for (let i = 1; i <= hours.length; i++) {
    if (i < hours.length && label(hours[i]) === label(hours[start])) continue;
    const days = i - 1 === start ? names[start] : `${names[start]}–${names[i - 1]}`;
    lines.push(`${days} ${label(hours[start])}`);
    start = i;
  }
  return lines;
}
