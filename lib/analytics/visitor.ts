import { createHmac, randomBytes } from "node:crypto";
import { deriveKey } from "@/lib/secret-box";
import { clientIpFrom } from "@/lib/request-ip";

// รหัสผู้เข้าชมแบบไม่ระบุตัวตน: HMAC(วันที่ไทย + IP + User-Agent) ด้วยกุญแจลับของระบบ
// - กุญแจ: กุญแจย่อย (HKDF) จาก SECRET_BOX_KEY ถ้าตั้งไว้ · ไม่ตั้ง = แบบเดิมจาก DATABASE_URL (dev, ดู lib/secret-box.ts)
// - production ที่ไม่ได้ตั้ง SECRET_BOX_KEY: deriveKey() throw → ไม่ให้เว็บล่ม ใช้กุญแจสุ่มต่อ process แทน (เตือนใน log)
//   ผลคือรหัสผู้เข้าชมไม่คงที่ข้ามการ restart (นับผู้เข้าชมไม่ซ้ำรายวันคลาดเคลื่อนได้) จนกว่าจะตั้ง SECRET_BOX_KEY
// - ไม่เก็บ IP ในฐานข้อมูล และย้อนกลับเป็น IP ไม่ได้ (ไม่มีกุญแจ)
// - เปลี่ยนทุกวัน → นับผู้เข้าชมไม่ซ้ำ "รายวัน" ได้ แต่ติดตามคนเดิมข้ามวันไม่ได้ (ไม่ต้องใช้ cookie)

const TZ_OFFSET = 7 * 3_600_000; // Asia/Bangkok

/** วันที่ตามเวลาไทย YYYY-MM-DD */
export const bangkokDay = (now = Date.now()) => new Date(now + TZ_OFFSET).toISOString().slice(0, 10);

let key: Buffer | null = null;

function visitorKey(): Buffer {
  if (key) return key;
  try {
    key = deriveKey("analytics/visitor/v1");
  } catch (e) {
    key = randomBytes(32);
    console.warn(
      `[analytics] ${(e as Error).message} — using a random per-process key for visitor ids ` +
        "(ids are not stable across restarts until SECRET_BOX_KEY is set)."
    );
  }
  return key;
}

export function visitorId(ip: string, ua: string, now = Date.now()) {
  return createHmac("sha256", visitorKey()).update(`${bangkokDay(now)}\0${ip}\0${ua}`).digest("base64url").slice(0, 22);
}

/** IP ของผู้เข้าชม (ที่เชื่อถือได้): X-Real-IP จาก nginx ก่อน แล้วค่อยค่าสุดท้ายของ X-Forwarded-For — ดู lib/request-ip.ts */
export function clientIp(headers: Headers) {
  return clientIpFrom(headers);
}
