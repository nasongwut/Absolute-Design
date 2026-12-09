// ชนิดไฟล์ที่อนุญาตให้อัปโหลดเข้าระบบควบคุมบริษัท + ตรวจ magic bytes (ไม่เชื่อนามสกุล/Content-Type จากผู้ใช้อย่างเดียว)

const startsWith = (b: Uint8Array, sig: number[], offset = 0) => b.length >= offset + sig.length && sig.every((x, i) => b[offset + i] === x);
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

export const isPng = (b: Uint8Array) => startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
export const isJpeg = (b: Uint8Array) => startsWith(b, [0xff, 0xd8, 0xff]);
export const isWebp = (b: Uint8Array) => startsWith(b, ascii("RIFF")) && startsWith(b, ascii("WEBP"), 8);
const isPdf = (b: Uint8Array) => startsWith(b, ascii("%PDF-"));
// docx / xlsx / pptx / zip = ไฟล์ zip (PK\3\4 หรือ zip ว่าง PK\5\6)
const isZip = (b: Uint8Array) => startsWith(b, [0x50, 0x4b, 0x03, 0x04]) || startsWith(b, [0x50, 0x4b, 0x05, 0x06]);
/** ข้อความล้วน: ไม่มี NUL byte ใน 8KB แรก */
const isText = (b: Uint8Array) => !b.subarray(0, 8192).includes(0);

type Rule = { mime: string; check: (b: Uint8Array) => boolean };

export const UPLOAD_TYPES: Record<string, Rule> = {
  pdf: { mime: "application/pdf", check: isPdf },
  png: { mime: "image/png", check: isPng },
  jpg: { mime: "image/jpeg", check: isJpeg },
  jpeg: { mime: "image/jpeg", check: isJpeg },
  webp: { mime: "image/webp", check: isWebp },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", check: isZip },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", check: isZip },
  pptx: { mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", check: isZip },
  zip: { mime: "application/zip", check: isZip },
  txt: { mime: "text/plain; charset=utf-8", check: isText },
  csv: { mime: "text/csv; charset=utf-8", check: isText },
};
export const UPLOAD_EXTENSIONS = Object.keys(UPLOAD_TYPES);

/** อักขระที่ห้ามใช้ในชื่อไฟล์ / โฟลเดอร์ (SharePoint ไม่รับ + กัน path แปลก ๆ) */
export const BAD_NAME_CHARS = /[:*?"<>|#%\\\u0000-\u001f\u007f]/;

/** ตรวจชื่อไฟล์ + นามสกุล + เนื้อไฟล์ → คืน { name, ext, mime } หรือ error (ข้อความภาษาไทย) */
export function checkUpload(fileName: string, body: ArrayBuffer): { ok: true; name: string; ext: string; mime: string } | { ok: false; error: string } {
  const name = fileName.normalize("NFC").trim().replace(/\s+/g, " ");
  if (!name || name.length > 200 || name.includes("/") || BAD_NAME_CHARS.test(name) || /^\.+$/.test(name) || name.endsWith("."))
    return { ok: false, error: 'ชื่อไฟล์ไม่ถูกต้อง (ห้ามใช้ / \\ : * ? " < > | # % และยาวไม่เกิน 200 ตัวอักษร)' };
  const ext = name.includes(".") ? name.slice(name.lastIndexOf(".") + 1).toLowerCase() : "";
  const rule = Object.hasOwn(UPLOAD_TYPES, ext) ? UPLOAD_TYPES[ext] : null;
  if (!rule) return { ok: false, error: `ไม่รองรับไฟล์ชนิดนี้ — อัปโหลดได้เฉพาะ ${UPLOAD_EXTENSIONS.join(", ")}` };
  if (body.byteLength === 0) return { ok: false, error: "ไฟล์ว่างเปล่า" };
  if (!rule.check(new Uint8Array(body))) return { ok: false, error: `เนื้อไฟล์ไม่ตรงกับนามสกุล .${ext}` };
  return { ok: true, name, ext, mime: rule.mime };
}
