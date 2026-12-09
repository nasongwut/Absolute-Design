import { prisma } from "@/lib/prisma";
import { SLUG, SLUG_MAX, decodeSlug } from "@/lib/slug";

// ตรวจ slug จาก URL ก่อนแตะฐานข้อมูล (กัน DoS: ยิง /th/products/<สุ่ม> ซ้ำ ๆ)
// คืน slug ที่ถอดรหัส/ตัวเล็กแล้ว หรือ null ถ้ารูปแบบไม่ถูกต้อง (หน้าเว็บตอบ 404 ทันที)
export function cleanSlug(raw: string): string | null {
  if (!raw || raw.length > SLUG_MAX * 12) return null; // ภาษาไทยที่ encode แล้วยาว ~9 ตัวต่ออักษร
  const slug = decodeSlug(raw);
  return slug.length <= SLUG_MAX && SLUG.test(slug) ? slug : null;
}

// ตรวจว่ามีจริงในฐานข้อมูลแบบถูก ๆ (อ่านเฉพาะ id ผ่าน unique index) ก่อนจะโหลดข้อมูลทั้งหมดแบบไม่ผ่านแคช
// ใช้เมื่อหา slug ในแคชไม่เจอ (เช่น เพิ่งเพิ่ม/เปลี่ยน slug ในหลังบ้าน) · เชื่อมฐานข้อมูลไม่ได้ = ถือว่าไม่มี
const found = (p: Promise<{ id: string } | null>) => p.then(Boolean).catch(() => false);

export const productExists = (slug: string) =>
  found(prisma.product.findFirst({ where: { slug, isActive: true }, select: { id: true } }));

export const productCategoryExists = (slug: string) =>
  found(prisma.category.findFirst({ where: { slug, products: { some: { isActive: true } } }, select: { id: true } }));

export const serviceExists = (slug: string) =>
  found(prisma.service.findFirst({ where: { slug, isActive: true }, select: { id: true } }));

export const serviceGroupExists = (slug: string) =>
  found(prisma.serviceGroup.findFirst({ where: { slug, services: { some: { isActive: true } } }, select: { id: true } }));

export const articleExists = (slug: string) =>
  found(prisma.content.findFirst({ where: { slug, status: "published" }, select: { id: true } }));

export const newsCategoryExists = (slug: string) =>
  found(prisma.contentCategory.findFirst({ where: { slug, contents: { some: { status: "published" } } }, select: { id: true } }));

export const workExists = (slug: string) =>
  found(prisma.work.findFirst({ where: { slug, isPublished: true }, select: { id: true } }));
