import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from "node:crypto";

// เข้ารหัสค่าลับที่ต้องเก็บในฐานข้อมูล (เช่น client secret ของ Microsoft) ด้วย AES-256-GCM
//
// v2 (แนะนำ): กุญแจหลักสุ่มแยก SECRET_BOX_KEY ใน .env (32 ไบต์ เขียนเป็น base64 หรือ hex)
//   - สร้างด้วย: openssl rand -base64 32
//   - กุญแจย่อยแยกตามงานด้วย HKDF-SHA256 (label คนละค่า = คนละกุญแจ)
//   - ผูก AAD (เช่น "microsoft.clientSecret") ไว้กับข้อความ → ย้ายค่าที่เข้ารหัสไปใช้ช่องอื่นไม่ได้
//   - เก็บสำเนา SECRET_BOX_KEY ไว้นอกชุด backup ของเซิร์ฟเวอร์ (ทำหายเมื่อไร = ต้องกรอก client secret ใหม่)
// v1 (เดิม, อ่านได้เพื่อย้ายข้อมูล): กุญแจ = sha256(user:password@db จาก DATABASE_URL)
//   - ใช้เมื่อยังไม่ตั้ง SECRET_BOX_KEY เท่านั้น และไม่ยอมทำงานถ้า DATABASE_URL ไม่มีรหัสผ่าน (กุญแจเดาได้)
//   - เมื่อตั้ง SECRET_BOX_KEY แล้ว ค่า v1 ยังอ่านได้ และระบบเข้ารหัสใหม่เป็น v2 ให้อัตโนมัติ (lib/microsoft/settings.ts)

const V1 = "v1:";
const V2 = "v2:";
const IV_BYTES = 12;
const TAG_BYTES = 16;
const DEFAULT_AAD = "secret-box";
const HKDF_SALT = "absolute/secret-box/hkdf-salt/v2";

let warned = false;
let cachedMaster: { raw: string; key: Buffer } | null = null;

/** กุญแจหลักจาก SECRET_BOX_KEY (null = ไม่ได้ตั้ง) — ตั้งไว้แต่รูปแบบผิด = throw */
function masterKey(): Buffer | null {
  const raw = process.env.SECRET_BOX_KEY?.trim() ?? "";
  if (!raw) return null;
  if (cachedMaster?.raw === raw) return cachedMaster.key;
  let key: Buffer | null = null;
  if (/^[0-9a-f]{64}$/i.test(raw)) key = Buffer.from(raw, "hex");
  else if (/^[A-Za-z0-9+/_-]+={0,2}$/.test(raw)) key = Buffer.from(raw.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  if (!key || key.length !== 32)
    throw new Error("SECRET_BOX_KEY must be 32 random bytes encoded as base64 or hex (generate: openssl rand -base64 32)");
  cachedMaster = { raw, key };
  return key;
}

/** ตั้ง SECRET_BOX_KEY แล้วหรือยัง (ตั้งแต่รูปแบบผิด = throw) */
export function hasSecretBoxKey(): boolean {
  return masterKey() !== null;
}

/** กุญแจ 32 ไบต์แบบเดิม (v1) จาก DATABASE_URL — allowWeak ใช้เฉพาะตอนถอดรหัสข้อมูลเก่าเพื่อย้ายเป็น v2 */
function legacyKey(label: string, allowWeak = false): Buffer {
  const raw = process.env.DATABASE_URL?.trim() ?? "";
  if (!raw) throw new Error("DATABASE_URL is not set");
  let material = raw;
  let password = "";
  try {
    const u = new URL(raw);
    password = decodeURIComponent(u.password);
    material = `${decodeURIComponent(u.username)}:${password}@${u.pathname.replace(/^\/+/, "")}`;
  } catch {
    // ไม่ใช่ URL — ใช้ทั้งข้อความเป็นวัตถุดิบของกุญแจ (ถือว่าอ่อน ถ้าไม่ได้ allowWeak)
  }
  if (!allowWeak && !password)
    throw new Error(
      "SECRET_BOX_KEY is not set and DATABASE_URL has no password, so the derived encryption key would be guessable. " +
        "Set SECRET_BOX_KEY in .env (openssl rand -base64 32) and restart."
    );
  if (!allowWeak && !warned) {
    warned = true;
    console.warn(
      "[secret-box] SECRET_BOX_KEY is not set — falling back to a key derived from DATABASE_URL (v1). " +
        "Set SECRET_BOX_KEY (openssl rand -base64 32) so stored secrets do not depend on the database password."
    );
  }
  return createHash("sha256").update(`absolute/${label}\0`).update(material).digest();
}

/** กุญแจย่อย 32 ไบต์จาก SECRET_BOX_KEY ด้วย HKDF-SHA256 (null = ไม่ได้ตั้ง SECRET_BOX_KEY) */
export function subkey(label: string): Buffer | null {
  const master = masterKey();
  if (!master) return null;
  return Buffer.from(hkdfSync("sha256", master, HKDF_SALT, `absolute/${label}`, 32));
}

/**
 * กุญแจ 32 ไบต์สำหรับงาน label (คนละ label = คนละกุญแจ)
 * มี SECRET_BOX_KEY → HKDF จากกุญแจนั้น · ไม่มี → แบบเดิมจาก DATABASE_URL (ต้องมีรหัสผ่าน)
 */
export function deriveKey(label: string): Buffer {
  return subkey(label) ?? legacyKey(label);
}

function encrypt(prefix: string, key: Buffer, plain: string, aad: string | null): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv, { authTagLength: TAG_BYTES });
  if (aad !== null) cipher.setAAD(Buffer.from(aad, "utf8"));
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return prefix + Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

function decrypt(b64: string, key: Buffer, aad: string | null): string | null {
  const buf = Buffer.from(b64, "base64url");
  if (buf.length < IV_BYTES + TAG_BYTES) return null;
  const decipher = createDecipheriv("aes-256-gcm", key, buf.subarray(0, IV_BYTES), { authTagLength: TAG_BYTES });
  if (aad !== null) decipher.setAAD(Buffer.from(aad, "utf8"));
  decipher.setAuthTag(buf.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  return Buffer.concat([decipher.update(buf.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf8");
}

/**
 * เข้ารหัสข้อความ ได้ผลลัพธ์ที่เก็บในฐานข้อมูลได้
 * มี SECRET_BOX_KEY → "v2:<base64url>" (ผูก aad) · ไม่มี → "v1:<base64url>" แบบเดิม
 * aad: ชื่อช่องที่เก็บค่า เช่น "microsoft.clientSecret" — ต้องส่งค่าเดียวกันตอน open()
 */
export function seal(plain: string, aad: string = DEFAULT_AAD): string {
  const k = subkey("secret-box/v2");
  if (k) return encrypt(V2, k, plain, aad);
  return encrypt(V1, legacyKey("secret-box/v1"), plain, null);
}

/** ถอดรหัส (null = ไม่มีค่า, รูปแบบผิด, aad ไม่ตรง หรือกุญแจไม่ตรง เช่น SECRET_BOX_KEY / รหัสผ่านฐานข้อมูลเปลี่ยน) */
export function open(sealed: string, aad: string = DEFAULT_AAD): string | null {
  try {
    if (sealed.startsWith(V2)) {
      const k = subkey("secret-box/v2");
      return k ? decrypt(sealed.slice(V2.length), k, aad) : null;
    }
    if (sealed.startsWith(V1)) {
      // มี SECRET_BOX_KEY แล้ว = อ่านค่าเก่าเพื่อย้ายเป็น v2 เท่านั้น จึงยอมกุญแจอ่อนได้
      return decrypt(sealed.slice(V1.length), legacyKey("secret-box/v1", hasSecretBoxKey()), null);
    }
    return null;
  } catch (e) {
    // ตั้งค่ากุญแจผิด (SECRET_BOX_KEY ผิดรูปแบบ / DATABASE_URL ไม่มีรหัสผ่าน) ต้องเห็นชัด ไม่ใช่เงียบเป็น null
    if (e instanceof Error && /SECRET_BOX_KEY|DATABASE_URL/.test(e.message)) throw e;
    return null;
  }
}

/** ค่าที่เข้ารหัสแบบเก่า (v1) และตอนนี้มี SECRET_BOX_KEY แล้ว → ควรเข้ารหัสใหม่เป็น v2 */
export function needsReseal(sealed: string): boolean {
  return sealed.startsWith(V1) && hasSecretBoxKey();
}
