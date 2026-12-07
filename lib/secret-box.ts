import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// เข้ารหัสค่าลับที่ต้องเก็บในฐานข้อมูล (เช่น client secret ของ Microsoft) ด้วย AES-256-GCM
// กุญแจคำนวณจาก user + password + ชื่อฐานข้อมูลใน DATABASE_URL จึงไม่ต้องตั้งค่าเพิ่มใน .env
// - ไฟล์ backup / dump ของฐานข้อมูลอย่างเดียวอ่านค่าลับไม่ได้ (ไม่มีรหัสผ่านฐานข้อมูลอยู่ในนั้น)
// - host / port / ?sslmode ไม่ใช้คำนวณ (ต่อผ่าน pooler, direct หรือ SSH tunnel ก็ได้กุญแจเดียวกัน)
// - ถ้าเปลี่ยนรหัสผ่านฐานข้อมูล ค่าที่เข้ารหัสไว้จะอ่านไม่ได้ ต้องกรอกค่าลับใหม่ในหลังบ้าน

const PREFIX = "v1:";
const IV_BYTES = 12;
const TAG_BYTES = 16;

/** กุญแจ 32 ไบต์สำหรับงาน label (คนละ label = คนละกุญแจ) คำนวณจากความลับใน DATABASE_URL */
export function deriveKey(label: string): Buffer {
  const raw = process.env.DATABASE_URL?.trim() ?? "";
  let material = raw;
  try {
    const u = new URL(raw);
    material = `${decodeURIComponent(u.username)}:${decodeURIComponent(u.password)}@${u.pathname.replace(/^\/+/, "")}`;
  } catch {
    // ไม่ใช่ URL — ใช้ทั้งข้อความเป็นวัตถุดิบของกุญแจ
  }
  if (!material) throw new Error("DATABASE_URL is not set");
  return createHash("sha256").update(`absolute/${label}\0`).update(material).digest();
}

const key = () => deriveKey("secret-box/v1");

/** เข้ารหัสข้อความ ได้ผลลัพธ์ที่เก็บในฐานข้อมูลได้ ("v1:<base64url>") */
export function seal(plain: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

/** ถอดรหัส (null = ไม่มีค่า, รูปแบบผิด หรือกุญแจไม่ตรง เช่นรหัสผ่านฐานข้อมูลเปลี่ยน) */
export function open(sealed: string): string | null {
  if (!sealed.startsWith(PREFIX)) return null;
  try {
    const buf = Buffer.from(sealed.slice(PREFIX.length), "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key(), buf.subarray(0, IV_BYTES));
    decipher.setAuthTag(buf.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    return Buffer.concat([decipher.update(buf.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
