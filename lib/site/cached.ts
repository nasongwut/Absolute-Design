import { cacheLife, cacheTag } from "next/cache";
import type { Locale } from "@/lib/i18n";
import { getCompany } from "./queries";

export const COMPANY_TAG = "company";

// ข้อมูลบริษัทสำหรับส่วนหัว/ส่วนท้ายทุกหน้า แคชไว้และล้างทันทีเมื่อแก้ในหลังบ้าน > ตั้งค่าบริษัท
// ถ้าเชื่อมฐานข้อมูลไม่ได้ หน้าเว็บยังแสดงได้ด้วยค่าตั้งต้น
export async function getSiteCompany(locale: Locale) {
  "use cache";
  cacheTag(COMPANY_TAG);
  cacheLife("hours");
  const company = await getCompany(locale).catch(() => null);
  return { company, year: new Date().getFullYear() };
}
