// ภาษาที่เว็บไซต์รองรับ ใช้ร่วมกันทั้งหลังบ้าน API และหน้าเว็บ (frontend)
//
// ข้อมูลในฐานข้อมูลเก็บ 2 ภาษาในแถวเดียวกัน:
//   ฟิลด์ปกติ (name, description, title, ...) = ภาษาไทย (ภาษาหลัก)
//   ฟิลด์ที่ลงท้ายด้วย En (nameEn, descriptionEn, ...) = ภาษาอังกฤษ
// ถ้ายังไม่ได้แปล (ฟิลด์ En ว่าง) จะแสดงภาษาไทยแทน

export const LOCALES = ["th", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "th";

export const LOCALE_LABEL: Record<Locale, string> = { th: "ไทย", en: "English" };

// สำหรับ Intl (วันที่ ตัวเลข สกุลเงิน)
export const INTL_LOCALE: Record<Locale, string> = { th: "th-TH", en: "en-US" };

export const isLocale = (v: unknown): v is Locale =>
  typeof v === "string" && (LOCALES as readonly string[]).includes(v);

// แปลงค่าจาก URL/header เป็นภาษาที่รองรับ เช่น "EN", "en-US" → "en", ค่าอื่น → ภาษาหลัก
export function toLocale(v: unknown): Locale {
  const s = typeof v === "string" ? v.trim().toLowerCase().slice(0, 2) : "";
  return isLocale(s) ? s : DEFAULT_LOCALE;
}

// เลือกข้อความตามภาษา (ไม่มีคำแปล = ใช้ภาษาไทย)
export const pick = (th: string, en: string, locale: Locale) =>
  locale === "en" && en.trim() ? en : th;

// เลือกภาษาจาก header Accept-Language ของเบราว์เซอร์ เช่น "en-US,en;q=0.9,th;q=0.8"
export function negotiateLocale(acceptLanguage: string | null | undefined): Locale {
  if (!acceptLanguage) return DEFAULT_LOCALE;
  const ranked = acceptLanguage
    .split(",")
    .map((part) => {
      const [tag, q] = part.trim().split(";q=");
      return { tag: tag.toLowerCase().slice(0, 2), q: q === undefined ? 1 : Number(q) || 0 };
    })
    .sort((a, b) => b.q - a.q);
  return ranked.find((r) => isLocale(r.tag))?.tag as Locale ?? DEFAULT_LOCALE;
}
