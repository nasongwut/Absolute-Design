// ผลงาน (Portfolio): ชนิดข้อมูลและการตรวจข้อมูล ใช้ร่วมกันทั้งหลังบ้านและ API

export type WorkCategory = "control" | "repair";
export const WORK_CATEGORIES: { value: WorkCategory; label: string }[] = [
  { value: "control", label: "งานปรับปรุงระบบ" },
  { value: "repair", label: "งานซ่อมอุปกรณ์" },
];

export type WorkPhoto = { src: string; caption: string; captionEn: string };

export type Work = {
  id: string;
  slug: string;
  category: WorkCategory;
  title: string;
  titleEn: string;
  description: string;
  descriptionEn: string;
  outcome: string;
  outcomeEn: string;
  machine: string;
  machineEn: string;
  coverUrl: string;
  beforeUrl: string;
  afterUrl: string;
  photos: WorkPhoto[];
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type WorkInput = Omit<Work, "id" | "createdAt" | "updatedAt">;

type Result<T> = { ok: true; data: T } | { ok: false; message: string };

// รูปที่ยอมรับ: ไฟล์ในเว็บ (/site/..., /media/...) หรือลิงก์ https
export const SAFE_IMAGE = /^(\/(site|media)\/[\w\-./]+|https:\/\/[^\s"'<>]+)$/;
const SLUG = /^[a-z0-9฀-๿]+(?:-[a-z0-9฀-๿]+)*$/;

export function slugifyWork(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9฀-๿]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

const s = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const img = (v: unknown) => {
  const x = String(v ?? "").trim();
  return x === "" || SAFE_IMAGE.test(x) ? x : null;
};

export function sanitizePhotos(v: unknown): WorkPhoto[] {
  if (!Array.isArray(v)) return [];
  return v
    .slice(0, 30)
    .map((p) => (p && typeof p === "object" ? (p as Record<string, unknown>) : {}))
    .map((p) => ({ src: img(p.src) ?? "", caption: s(p.caption, 200), captionEn: s(p.captionEn, 200) }))
    .filter((p) => p.src);
}

export function parseWorkInput(body: Record<string, unknown>): Result<WorkInput> {
  const title = s(body.title, 300);
  const titleEn = s(body.titleEn, 300);
  const slug = (s(body.slug, 80) || slugifyWork(titleEn || title)).toLowerCase();
  const category = body.category === "repair" ? "repair" : body.category === "control" ? "control" : null;
  const images = ["coverUrl", "beforeUrl", "afterUrl"].map((k) => img(body[k]));
  const sortOrder = Number(body.sortOrder ?? 0);

  if (!title) return { ok: false, message: "กรุณากรอกชื่อผลงาน (ไทย)" };
  if (!category) return { ok: false, message: "กรุณาเลือกหมวดงาน" };
  if (!slug || !SLUG.test(slug)) return { ok: false, message: "ลิงก์ (slug) ใช้ได้เฉพาะ a–z, 0–9, ภาษาไทย และขีด (-)" };
  if (images.some((x) => x === null)) return { ok: false, message: "ลิงก์รูปไม่ถูกต้อง" };
  if (Boolean(images[1]) !== Boolean(images[2]))
    return { ok: false, message: "รูปเทียบก่อน–หลัง ต้องมีทั้งรูปก่อนและรูปหลัง (หรือว่างทั้งคู่)" };
  if (!Number.isInteger(sortOrder) || Math.abs(sortOrder) > 100000) return { ok: false, message: "ลำดับต้องเป็นจำนวนเต็ม" };

  const photos = sanitizePhotos(body.photos);
  const coverUrl = images[0] || photos[0]?.src || images[2] || "";
  if (!coverUrl) return { ok: false, message: "กรุณาใส่รูปปก หรือรูปผลงานอย่างน้อย 1 รูป" };

  return {
    ok: true,
    data: {
      slug,
      category,
      title,
      titleEn,
      description: s(body.description, 5000),
      descriptionEn: s(body.descriptionEn, 5000),
      outcome: s(body.outcome, 1000),
      outcomeEn: s(body.outcomeEn, 1000),
      machine: s(body.machine, 200),
      machineEn: s(body.machineEn, 200),
      coverUrl,
      beforeUrl: images[1] ?? "",
      afterUrl: images[2] ?? "",
      photos,
      isPublished: body.isPublished !== false,
      sortOrder,
    },
  };
}
