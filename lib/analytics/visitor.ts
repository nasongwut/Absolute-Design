import { createHmac } from "node:crypto";
import { deriveKey } from "@/lib/secret-box";

// รหัสผู้เข้าชมแบบไม่ระบุตัวตน: HMAC(วันที่ไทย + IP + User-Agent) ด้วยกุญแจลับของระบบ
// - ไม่เก็บ IP ในฐานข้อมูล และย้อนกลับเป็น IP ไม่ได้ (ไม่มีกุญแจ)
// - เปลี่ยนทุกวัน → นับผู้เข้าชมไม่ซ้ำ "รายวัน" ได้ แต่ติดตามคนเดิมข้ามวันไม่ได้ (ไม่ต้องใช้ cookie)

const TZ_OFFSET = 7 * 3_600_000; // Asia/Bangkok

/** วันที่ตามเวลาไทย YYYY-MM-DD */
export const bangkokDay = (now = Date.now()) => new Date(now + TZ_OFFSET).toISOString().slice(0, 10);

let key: Buffer | null = null;

export function visitorId(ip: string, ua: string, now = Date.now()) {
  key ??= deriveKey("analytics/visitor/v1");
  return createHmac("sha256", key).update(`${bangkokDay(now)}\0${ip}\0${ua}`).digest("base64url").slice(0, 22);
}

/** IP ของผู้เข้าชม: X-Real-IP จาก nginx ก่อน (ปลอมจากฝั่งผู้ใช้ไม่ได้) แล้วค่อย X-Forwarded-For */
export function clientIp(headers: Headers) {
  return headers.get("x-real-ip")?.trim() || headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
}
