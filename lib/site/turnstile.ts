// Cloudflare Turnstile (CAPTCHA แบบไม่ต้องกดรูป) สำหรับฟอร์มติดต่อ — เปิดใช้ได้ตามต้องการ
// เปิดใช้: สร้าง widget ที่ https://dash.cloudflare.com → Turnstile แล้วตั้งค่าใน .env ของเซิร์ฟเวอร์
//   NEXT_PUBLIC_TURNSTILE_SITE_KEY=<site key>   (ฟอร์มแสดง widget — ต้อง build ใหม่หลังตั้งค่า เพราะฝังตอน build)
//   TURNSTILE_SECRET_KEY=<secret key>           (/api/contact ตรวจ token ทุกครั้ง)
// ไม่ได้ตั้ง TURNSTILE_SECRET_KEY = ข้ามการตรวจ (ยังมี honeypot + rate limit ต่อ IP + เพดานรวมทั้งเว็บ)
// ต้องตั้งทั้งคู่พร้อมกัน: ตั้งแค่ secret แต่ไม่มี site key → ฟอร์มส่งไม่ผ่าน

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export const turnstileEnabled = () => Boolean(process.env.TURNSTILE_SECRET_KEY);

export async function verifyTurnstile(token: string, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  if (!token || token.length > 2048) return false;
  const form = new URLSearchParams({ secret, response: token });
  if (ip) form.set("remoteip", ip);
  try {
    const res = await fetch(VERIFY_URL, { method: "POST", body: form, signal: AbortSignal.timeout(8000), cache: "no-store" });
    const json = (await res.json().catch(() => null)) as { success?: boolean } | null;
    return json?.success === true;
  } catch {
    return false; // ตรวจไม่ได้ = ไม่ผ่าน (fail closed)
  }
}
