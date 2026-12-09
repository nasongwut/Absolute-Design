import { prisma } from "@/lib/prisma";
import type { EnquiryStatus } from "@/lib/enquiries";

// ระยะเก็บข้อมูลตามหน้านโยบายความเป็นส่วนตัว (app/(site)/[lang]/privacy-policy):
// · IP ของผู้ส่งฟอร์มติดต่อ เก็บ 90 วัน (ทุกสถานะ)
// · ข้อความติดต่อ (พร้อมไฟล์แนบ) เก็บ 2 ปีนับจากวันที่ได้รับ — ลบเฉพาะสถานะ ใหม่ / เสร็จสิ้น / ยกเลิก
//   งานที่ยังดำเนินอยู่ (กำลังพิจารณา, ติดต่อแล้ว, เสนอราคาแล้ว, กำลังดำเนินงาน) เก็บไว้จนกว่าจะปิดงาน
// เรียกจาก /api/contact และ /api/track (ไม่ต้องตั้ง cron) อย่างมาก 6 ชม./ครั้งต่อ process และไม่ทำให้คำขอหลักล้ม
const IP_DAYS = 90;
const KEEP_DAYS = 730;
const DAY = 86_400_000;
const PURGEABLE: EnquiryStatus[] = ["new", "done", "cancelled"];

let last = 0;
export async function purgeExpiredEnquiries(now = Date.now()) {
  if (now - last < 6 * 3_600_000) return;
  last = now;
  try {
    await prisma.enquiry.updateMany({ where: { ip: { not: null }, createdAt: { lt: new Date(now - IP_DAYS * DAY) } }, data: { ip: null } });
    await prisma.enquiry.deleteMany({
      where: { createdAt: { lt: new Date(now - KEEP_DAYS * DAY) }, status: { in: PURGEABLE } },
    });
  } catch (e) {
    console.error("[retention] purge failed", (e as Error).message);
  }
}
