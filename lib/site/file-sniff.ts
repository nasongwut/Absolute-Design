// major brand ของกล่อง ftyp ที่รับ (4 ตัวอักษร รวมช่องว่าง) — "qt  " = QuickTime (.mov)
const VIDEO_BRANDS: Record<string, string> = {
  isom: "video/mp4",
  iso2: "video/mp4",
  mp41: "video/mp4",
  mp42: "video/mp4",
  avc1: "video/mp4",
  "M4V ": "video/mp4",
  dash: "video/mp4",
  "3gp4": "video/mp4",
  "3gp5": "video/mp4",
  "qt  ": "video/quicktime",
};

// ตรวจชนิดไฟล์จากเนื้อไฟล์จริง (magic bytes) ไม่เชื่อ MIME/ชื่อไฟล์ที่ผู้ส่งกำหนด
// คืน MIME ที่ตรวจได้ หรือ null ถ้าไม่ใช่ชนิดที่รู้จัก
export function sniffMime(b: Uint8Array): string | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a)
    return "image/png";
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return "image/gif"; // GIF8
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50)
    return "image/webp"; // RIFF....WEBP
  // ISO BMFF: <size 4 ไบต์> "ftyp" <major brand> — รับเฉพาะ brand ของวิดีโอที่รู้จัก
  // (ISO BMFF ใช้กับรูป HEIC/AVIF/MIF1 ฯลฯ ด้วย → brand อื่นไม่รับ ไม่เดาว่าเป็น MP4)
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) {
    const brand = String.fromCharCode(b[8], b[9], b[10], b[11]);
    return Object.hasOwn(VIDEO_BRANDS, brand) ? VIDEO_BRANDS[brand] : null;
  }
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "video/webm"; // EBML (WebM/Matroska)
  return null;
}

export const EXT_OF: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
};

// ชื่อไฟล์ที่ปลอดภัย: ตัด path และนามสกุลเดิมทั้งหมดออก (กัน "ใบเสนอราคา.pdf.exe")
// เหลือเฉพาะตัวอักษร/ตัวเลข (รวมภาษาไทย) ช่องว่าง _ - แล้วต่อนามสกุลตามชนิดที่ตรวจได้จริง
export function safeFileName(original: string, mime: string): string {
  const ext = EXT_OF[mime] ?? "bin";
  const leaf = String(original ?? "").split(/[\\/]/).pop() ?? "";
  const dot = leaf.indexOf(".");
  const stem = (dot > 0 ? leaf.slice(0, dot) : leaf.replace(/^\.+/, ""))
    .normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N} _-]+/gu, "_")
    .replace(/\s+/g, " ")
    .replace(/_+/g, "_")
    .trim()
    .slice(0, 80)
    .replace(/^[\s._-]+|[\s._-]+$/g, "");
  return `${stem || "file"}.${ext}`;
}
