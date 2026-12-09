// slug = ท้ายลิงก์หน้าเว็บ เช่น /th/products/<slug> ใช้ร่วมกันทั้ง 2 ภาษา
// ใช้ได้: a–z, 0–9, ภาษาไทย และขีด (-) ไม่เกิน 80 ตัว
export const SLUG = /^[a-z0-9฀-๿]+(?:-[a-z0-9฀-๿]+)*$/;
export const SLUG_MAX = 80;
export const SLUG_HINT = "ใช้ได้เฉพาะ a–z, 0–9, ภาษาไทย และขีด (-) ไม่เกิน 80 ตัว";

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9฀-๿]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX)
    .replace(/-+$/g, "");
}

// ค่าที่ผู้ใช้กรอก (ว่าง = สร้างจาก fallback เช่นชื่อภาษาอังกฤษ)
export function parseSlug(raw: unknown, ...fallbacks: string[]): { ok: true; slug: string } | { ok: false; message: string } {
  const given = String(raw ?? "").trim().toLowerCase();
  const slug = given || fallbacks.map((f) => slugify(f ?? "")).find(Boolean) || "";
  if (!slug || slug.length > SLUG_MAX || !SLUG.test(slug)) return { ok: false, message: `ลิงก์ (slug) ${SLUG_HINT}` };
  return { ok: true, slug };
}

// ค่าใน URL อาจถูก encode (ภาษาไทย) — ถอดกลับแบบไม่ throw (%E0 ที่ไม่ครบ → ใช้ค่าเดิม แทนที่จะ error 500)
export function decodeParam(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

// slug ใน URL อาจถูก encode (ภาษาไทย) — ถอดกลับก่อนค้นหา
export function decodeSlug(s: string): string {
  return decodeParam(s).toLowerCase();
}
