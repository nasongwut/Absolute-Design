// ใช้ได้ทั้ง client และ server (ไม่มี dependency ฝั่งเซิร์ฟเวอร์)

/** โฟลเดอร์ในรูปแบบ "a/b/c" (null = ไม่ถูกต้อง) */
export function normalizeFolder(input: string): string | null {
  const parts = input.replace(/\\/g, "/").split("/").map((s) => s.trim()).filter(Boolean);
  if (parts.some((s) => s === "." || s === ".." || /[:*?"<>|#%]/.test(s))) return null;
  const path = parts.join("/");
  return path.length > 400 ? null : path;
}
