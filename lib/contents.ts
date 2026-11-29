// ชนิดข้อมูลและการตรวจสอบเนื้อหา/กลุ่มเนื้อหา ใช้ร่วมกันทั้งหน้าเว็บ (client) และ API (server)
import { MAX_IMAGE_BYTES } from "./products";

export type ContentStatus = "draft" | "published";

export const CONTENT_STATUS: Record<ContentStatus, { label: string; cls: string }> = {
  draft: { label: "ฉบับร่าง", cls: "bg-[#eceff1] text-[#44535f]" },
  published: { label: "เผยแพร่แล้ว", cls: "bg-[#ddf3e5] text-[#1b6e3c]" },
};

export type Content = {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  coverUrl: string;
  status: ContentStatus;
  publishedAt: string | null;
  categoryId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ContentCategory = {
  id: string;
  name: string;
  description: string;
  createdAt: string;
};

export type ContentCategoryWithCount = ContentCategory & { contentCount: number };

export type ContentInput = Pick<
  Content,
  "title" | "slug" | "excerpt" | "body" | "coverUrl" | "status" | "categoryId"
>;

type Result<T> = { ok: true; data: T } | { ok: false; message: string };

// ตัวอักษรอังกฤษพิมพ์เล็ก ตัวเลข ภาษาไทย คั่นด้วยขีด เช่น "summer-sale-2026"
const SLUG = /^[a-z0-9฀-๿]+(?:-[a-z0-9฀-๿]+)*$/;

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFC")
    .replace(/[^a-z0-9฀-๿]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

export function parseContentInput(body: Record<string, unknown>): Result<ContentInput> {
  const title = String(body.title ?? "").trim();
  const slugRaw = String(body.slug ?? "").trim();
  const slug = slugRaw ? slugRaw.toLowerCase() : slugify(title);
  const excerpt = String(body.excerpt ?? "").trim();
  const text = String(body.body ?? "");
  const coverUrl = String(body.coverUrl ?? "").trim();
  const status: ContentStatus = body.status === "published" ? "published" : "draft";
  const categoryId =
    typeof body.categoryId === "string" && body.categoryId !== "" ? body.categoryId : null;

  if (!title) return { ok: false, message: "กรุณากรอกหัวข้อ" };
  if (title.length > 200) return { ok: false, message: "หัวข้อยาวเกิน 200 ตัวอักษร" };
  if (!slug || slug.length > 80 || !SLUG.test(slug))
    return {
      ok: false,
      message: "ลิงก์ (slug) ใช้ได้เฉพาะ a–z, 0–9, ภาษาไทย และขีด (-) ไม่เกิน 80 ตัว เช่น summer-sale-2026",
    };
  if (excerpt.length > 300) return { ok: false, message: "คำโปรยยาวเกิน 300 ตัวอักษร" };
  if (text.length > 100_000) return { ok: false, message: "เนื้อหายาวเกิน 100,000 ตัวอักษร" };
  if (status === "published" && !text.trim())
    return { ok: false, message: "กรุณาเขียนเนื้อหาก่อนเผยแพร่" };
  if (coverUrl && !/^(https?:\/\/|data:image\/(png|jpeg|webp);base64,)/.test(coverUrl))
    return { ok: false, message: "รูปปกต้องเป็นลิงก์ http(s) หรือไฟล์ PNG, JPG, WebP" };
  if (coverUrl.startsWith("data:") && coverUrl.length > MAX_IMAGE_BYTES * 1.37 + 100)
    return { ok: false, message: "รูปปกต้องไม่เกิน 1 MB" };

  return { ok: true, data: { title, slug, excerpt, body: text, coverUrl, status, categoryId } };
}

export function parseContentCategoryInput(
  body: Record<string, unknown>
): Result<Pick<ContentCategory, "name" | "description">> {
  const name = String(body.name ?? "").trim();
  const description = String(body.description ?? "").trim();
  if (!name) return { ok: false, message: "กรุณากรอกชื่อกลุ่มเนื้อหา" };
  if (name.length > 60) return { ok: false, message: "ชื่อกลุ่มยาวเกิน 60 ตัวอักษร" };
  if (description.length > 300) return { ok: false, message: "คำอธิบายยาวเกิน 300 ตัวอักษร" };
  return { ok: true, data: { name, description } };
}
