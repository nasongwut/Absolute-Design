import { getSitePage, getSitePageFresh } from "@/lib/cms/store";
import { SLUG, slugify } from "@/lib/slug";

// slug ของการ์ดบริการหลัก 4 ใบ (หลังบ้าน > เว็บไซต์ > บริการ > การ์ดบริการ)
// ต้องเหมือนกันทั้ง 2 ภาษา: ใช้ช่อง slug (ช่องไทย) ถ้าไม่กรอก/ไม่ถูกต้อง สร้างจากหัวข้อภาษาอังกฤษ
export async function serviceCardSlugs(fresh = false): Promise<string[]> {
  const en = fresh ? await getSitePageFresh("services", "en") : await getSitePage("services", "en");
  const used = new Set<string>();
  return en.scope.cards.map((card, i) => {
    const given = card.slug.trim().toLowerCase();
    let slug = (given && SLUG.test(given) ? given : slugify(card.title)) || `service-${i + 1}`;
    for (let n = 2; used.has(slug); n++) slug = `${slug.replace(/-\d+$/, "")}-${n}`;
    used.add(slug);
    return slug;
  });
}
