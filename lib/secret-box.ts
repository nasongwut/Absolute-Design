import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from "node:crypto";

// เข้ารหัสค่าลับที่ต้องเก็บในฐานข้อมูล (เช่น client secret ของ Microsoft) ด้วย AES-256-GCM
//
// v2 (แนะนำ): กุญแจหลักสุ่มแยก SECRET_BOX_KEY ใน .env (32 ไบต์ เขียนเป็น base64 หรือ hex)
//   - สร้างด้วย: openssl rand -base64 32
//   - กุญแจย่อยแยกตามงานด้วย HKDF-SHA256 (label คนละค่า = คนละกุญแจ)
//   - ผูก AAD (เช่น "microsoft.clientSecret") ไว้กับข้อความ → ย้ายค่าที่เข้ารหัสไปใช้ช่องอื่นไม่ได้
//   - เก็บสำเนา SECRET_BOX_KEY ไว้นอกชุด backup ของเซิร์ฟเวอร์ (ทำหายเมื่อไร = ต้องกรอก client secret ใหม่)
//   - production (NODE_ENV=production) ต้องตั้ง SECRET_BOX_KEY เสมอ: ไม่ตั้ง = seal()/deriveKey() throw (fail closed)
// เปลี่ยนกุญแจ (rotation): ย้ายค่าเดิมไปไว้ที่ SECRET_BOX_KEY_PREVIOUS แล้วตั้ง SECRET_BOX_KEY ใหม่
//   - open() ลองกุญแจปัจจุบันก่อน แล้วค่อยกุญแจเดิม (ใช้ "ถอดรหัส v2" เท่านั้น — ไม่ใช้เข้ารหัส)
//   - lib/microsoft/settings.ts เข้ารหัสใหม่ด้วยกุญแจปัจจุบันให้อัตโนมัติ (needsReseal) → ลบ SECRET_BOX_KEY_PREVIOUS ได้ภายหลัง
// v1 (เดิม, อ่านได้เพื่อย้ายข้อมูลเท่านั้น): กุญแจ = sha256(user:password@db จาก DATABASE_URL)
//   - development: ใช้เข้ารหัสได้เมื่อยังไม่ตั้ง SECRET_BOX_KEY (ไม่ยอมถ้า DATABASE_URL ไม่มีรหัสผ่าน = กุญแจเดาได้)
//   - production: ไม่เข้ารหัสแบบ v1 อีก แต่ยังถอดรหัสค่าเก่าได้ (log เตือนครั้งเดียว)
//   - เมื่อตั้ง SECRET_BOX_KEY แล้ว ค่า v1 ยังอ่านได้ และระบบเข้ารหัสใหม่เป็น v2 ให้อัตโนมัติ (lib/microsoft/settings.ts)

const V1 = "v1:";
const V2 = "v2:";
const IV_BYTES = 12;
const TAG_BYTES = 16;
const DEFAULT_AAD = "secret-box";
const HKDF_SALT = "absolute/secret-box/hkdf-salt/v2";
const GENERATE_HINT = "generate: openssl rand -base64 32";

let warned = false;
let warnedV1Read = false;
const keyCache = new Map<string, { raw: string; key: Buffer }>();

const isProduction = () => process.env.NODE_ENV === "production";

/** กุญแจ 32 ไบต์จากตัวแปร env ชื่อ name (null = ไม่ได้ตั้ง) — ตั้งไว้แต่รูปแบบผิด = throw */
function envKey(name: "SECRET_BOX_KEY" | "SECRET_BOX_KEY_PREVIOUS"): Buffer | null {
  const raw = process.env[name]?.trim() ?? "";
  if (!raw) return null;
  const cached = keyCache.get(name);
  if (cached?.raw === raw) return cached.key;
  let key: Buffer | null = null;
  if (/^[0-9a-f]{64}$/i.test(raw)) key = Buffer.from(raw, "hex");
  else if (/^[A-Za-z0-9+/_-]+={0,2}$/.test(raw)) key = Buffer.from(raw.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  if (!key || key.length !== 32)
    throw new Error(`${name} must be 32 random bytes encoded as base64 or hex (${GENERATE_HINT})`);
  keyCache.set(name, { raw, key });
  return key;
}

/** กุญแจหลักจาก SECRET_BOX_KEY (null = ไม่ได้ตั้ง) — ตั้งไว้แต่รูปแบบผิด = throw */
const masterKey = () => envKey("SECRET_BOX_KEY");

/** production ห้ามทำงานต่อโดยไม่มี SECRET_BOX_KEY (ไม่ถอยไปใช้กุญแจจาก DATABASE_URL) */
function missingKeyInProduction(): Error {
  return new Error(
    `SECRET_BOX_KEY is not set. It is required when NODE_ENV=production (${GENERATE_HINT}); ` +
      "add it to the server .env, keep a copy outside the server backups, and restart the app."
  );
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
        `Set SECRET_BOX_KEY in .env (${GENERATE_HINT}) and restart.`
    );
  if (!allowWeak && !warned) {
    warned = true;
    console.warn(
      "[secret-box] SECRET_BOX_KEY is not set — falling back to a key derived from DATABASE_URL (v1). " +
        `Set SECRET_BOX_KEY (${GENERATE_HINT}) so stored secrets do not depend on the database password.`
    );
  }
  return createHash("sha256").update(`absolute/${label}\0`).update(material).digest();
}

const hkdf = (master: Buffer, label: string) => Buffer.from(hkdfSync("sha256", master, HKDF_SALT, `absolute/${label}`, 32));

/** กุญแจย่อย 32 ไบต์จาก SECRET_BOX_KEY ด้วย HKDF-SHA256 (null = ไม่ได้ตั้ง SECRET_BOX_KEY) */
export function subkey(label: string): Buffer | null {
  const master = masterKey();
  return master ? hkdf(master, label) : null;
}

/** กุญแจย่อยจาก SECRET_BOX_KEY_PREVIOUS (ใช้ถอดรหัสระหว่างเปลี่ยนกุญแจเท่านั้น) */
function previousSubkey(label: string): Buffer | null {
  const prev = envKey("SECRET_BOX_KEY_PREVIOUS");
  return prev ? hkdf(prev, label) : null;
}

/**
 * กุญแจ 32 ไบต์สำหรับงาน label (คนละ label = คนละกุญแจ)
 * มี SECRET_BOX_KEY → HKDF จากกุญแจนั้น
 * ไม่มี → production: throw (fail closed) · development: แบบเดิมจาก DATABASE_URL (ต้องมีรหัสผ่าน)
 */
export function deriveKey(label: string): Buffer {
  const k = subkey(label);
  if (k) return k;
  if (isProduction()) throw missingKeyInProduction();
  return legacyKey(label);
}

function encrypt(prefix: string, key: Buffer, plain: string, aad: string | null): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv, { authTagLength: TAG_BYTES });
  if (aad !== null) cipher.setAAD(Buffer.from(aad, "utf8"));
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return prefix + Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

/** ถอดรหัส — null = ข้อมูลสั้นเกิน หรือกุญแจ/aad ไม่ตรง (auth tag ไม่ผ่าน) */
function decrypt(b64: string, key: Buffer, aad: string | null): string | null {
  const buf = Buffer.from(b64, "base64url");
  if (buf.length < IV_BYTES + TAG_BYTES) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, buf.subarray(0, IV_BYTES), { authTagLength: TAG_BYTES });
    if (aad !== null) decipher.setAAD(Buffer.from(aad, "utf8"));
    decipher.setAuthTag(buf.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    return Buffer.concat([decipher.update(buf.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/**
 * เข้ารหัสข้อความ ได้ผลลัพธ์ที่เก็บในฐานข้อมูลได้
 * มี SECRET_BOX_KEY → "v2:<base64url>" (ผูก aad)
 * ไม่มี → production: throw (fail closed) · development: "v1:<base64url>" แบบเดิม
 * aad: ชื่อช่องที่เก็บค่า เช่น "microsoft.clientSecret" — ต้องส่งค่าเดียวกันตอน open()
 */
export function seal(plain: string, aad: string = DEFAULT_AAD): string {
  const k = subkey("secret-box/v2");
  if (k) return encrypt(V2, k, plain, aad);
  if (isProduction()) throw missingKeyInProduction();
  return encrypt(V1, legacyKey("secret-box/v1"), plain, null);
}

type Opened = { plain: string; withPrevious: boolean } | null;

function openDetailed(sealed: string, aad: string): Opened {
  if (sealed.startsWith(V2)) {
    const body = sealed.slice(V2.length);
    const current = subkey("secret-box/v2");
    const a = current ? decrypt(body, current, aad) : null;
    if (a !== null) return { plain: a, withPrevious: false };
    // ระหว่างเปลี่ยนกุญแจ: ค่าที่เข้ารหัสด้วยกุญแจเดิม
    const prev = previousSubkey("secret-box/v2");
    const b = prev ? decrypt(body, prev, aad) : null;
    return b !== null ? { plain: b, withPrevious: true } : null;
  }
  if (sealed.startsWith(V1)) {
    if (!warnedV1Read && (isProduction() || hasSecretBoxKey())) {
      warnedV1Read = true;
      console.warn(
        "[secret-box] read a legacy v1 secret (key derived from DATABASE_URL) — it is re-sealed as v2 when SECRET_BOX_KEY is set; " +
          "re-enter the secret in the admin if it cannot be read."
      );
    }
    // มี SECRET_BOX_KEY แล้ว = อ่านค่าเก่าเพื่อย้ายเป็น v2 เท่านั้น จึงยอมกุญแจอ่อนได้
    const plain = decrypt(sealed.slice(V1.length), legacyKey("secret-box/v1", hasSecretBoxKey()), null);
    return plain !== null ? { plain, withPrevious: false } : null;
  }
  return null;
}

/** ถอดรหัส (null = ไม่มีค่า, รูปแบบผิด, aad ไม่ตรง หรือกุญแจไม่ตรง เช่น SECRET_BOX_KEY / รหัสผ่านฐานข้อมูลเปลี่ยน) */
export function open(sealed: string, aad: string = DEFAULT_AAD): string | null {
  try {
    return openDetailed(sealed, aad)?.plain ?? null;
  } catch (e) {
    // ตั้งค่ากุญแจผิด (SECRET_BOX_KEY ผิดรูปแบบ / DATABASE_URL ไม่มีรหัสผ่าน) ต้องเห็นชัด ไม่ใช่เงียบเป็น null
    if (e instanceof Error && /SECRET_BOX_KEY|DATABASE_URL/.test(e.message)) throw e;
    return null;
  }
}

/**
 * ควรเข้ารหัสใหม่ด้วยกุญแจปัจจุบันหรือไม่:
 * - ค่าแบบเก่า (v1) และตอนนี้มี SECRET_BOX_KEY แล้ว
 * - ค่า v2 ที่อ่านได้ด้วย SECRET_BOX_KEY_PREVIOUS เท่านั้น (ระหว่างเปลี่ยนกุญแจ — ต้องส่ง aad ให้ตรง)
 */
export function needsReseal(sealed: string, aad: string = DEFAULT_AAD): boolean {
  if (!hasSecretBoxKey()) return false;
  if (sealed.startsWith(V1)) return true;
  if (!sealed.startsWith(V2) || !process.env.SECRET_BOX_KEY_PREVIOUS?.trim()) return false;
  try {
    return openDetailed(sealed, aad)?.withPrevious === true;
  } catch {
    return false;
  }
}
