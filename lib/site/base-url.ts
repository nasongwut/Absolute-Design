import { cacheLife, cacheTag } from "next/cache";
import { COMPANY_TAG } from "@/lib/site/cached";
import { prisma } from "@/lib/prisma";

// โดเมนจริงของเว็บไซต์ (ใช้ใน sitemap.xml / robots.txt ซึ่งต้องเป็นลิงก์เต็ม)
// 1) SITE_URL ใน .env (เช่น https://www.absolutedesign.co.th)
// 2) ไม่ตั้ง → ช่อง "เว็บไซต์" ใน หลังบ้าน > ตั้งค่าบริษัท
// 3) ไม่มีทั้งคู่ → http://localhost:3000
const clean = (v: string | undefined | null) => {
  const s = (v ?? "").trim().replace(/\/+$/, "");
  if (!s) return "";
  const withProto = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withProto);
    return `${u.protocol}//${u.host}`;
  } catch {
    return "";
  }
};

async function companyWebsite() {
  "use cache";
  cacheTag(COMPANY_TAG);
  cacheLife("days");
  const c = await prisma.companySetting.findUnique({ where: { id: 1 }, select: { website: true } }).catch(() => null);
  return c?.website ?? "";
}

export async function siteBaseUrl() {
  return clean(process.env.SITE_URL) || clean(await companyWebsite()) || "http://localhost:3000";
}
