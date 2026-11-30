import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { pick, type Locale } from "@/lib/i18n";
import { publicImage } from "./data-image";

// บริการจากหลังบ้าน > บริการ > รายการบริการ (เฉพาะที่เปิดให้บริการ) แปลตามภาษาแล้ว
// แก้บริการ/กลุ่มการให้บริการในหลังบ้าน → revalidateTag(SERVICES_TAG) หน้าเว็บอัปเดตทันที
export const SERVICES_TAG = "site-services";

export type PublicService = {
  id: string;
  slug: string;
  code: string;
  name: string;
  description: string;
  price: number;
  durationMin: number;
  image: string;
  groupSlug: string;
  groupName: string;
};

export type PublicServiceGroup = { id: string; slug: string; name: string; description: string; count: number };

async function load() {
  const [services, groups] = await Promise.all([
    prisma.service.findMany({ where: { isActive: true }, orderBy: [{ createdAt: "asc" }] }).catch(() => []),
    prisma.serviceGroup.findMany({ orderBy: { createdAt: "asc" } }).catch(() => []),
  ]);
  return {
    services: services.map((s) => ({ ...s, price: Number(s.price), updatedAt: s.updatedAt.toISOString(), createdAt: s.createdAt.toISOString() })),
    groups,
  };
}

async function published() {
  "use cache";
  cacheTag(SERVICES_TAG);
  cacheLife("days");
  return load();
}

// fresh = อ่านจากฐานข้อมูลตรง (ใช้เมื่อหา slug ในแคชไม่เจอ เช่น เพิ่งเพิ่ม/เผยแพร่)
export async function listServices(locale: Locale, fresh = false) {
  const { services, groups } = fresh ? await load() : await published();
  const byId = new Map(groups.map((g) => [g.id, g]));
  const list: PublicService[] = services.map((s) => {
    const g = s.groupId ? byId.get(s.groupId) : undefined;
    return {
      id: s.id,
      slug: s.slug,
      code: s.code,
      name: pick(s.name, s.nameEn, locale),
      description: pick(s.description, s.descriptionEn, locale),
      price: s.price,
      durationMin: s.durationMin,
      image: publicImage("service", s.id, s.imageUrl, s.updatedAt),
      groupSlug: g?.slug ?? "",
      groupName: g ? pick(g.name, g.nameEn, locale) : "",
    };
  });
  const count = (id: string) => services.filter((s) => s.groupId === id).length;
  return {
    services: list,
    groups: groups
      .filter((g) => count(g.id) > 0)
      .map<PublicServiceGroup>((g) => ({
        id: g.id,
        slug: g.slug,
        name: pick(g.name, g.nameEn, locale),
        description: pick(g.description, g.descriptionEn, locale),
        count: count(g.id),
      })),
  };
}

export async function serviceSlugs() {
  const { services, groups } = await published();
  const used = new Set(services.map((s) => s.groupId));
  return { services: services.map((s) => s.slug), groups: groups.filter((g) => used.has(g.id)).map((g) => g.slug) };
}
