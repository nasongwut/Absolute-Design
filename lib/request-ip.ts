// IP ของผู้ใช้จริง — ห้ามใช้ค่าแรกของ X-Forwarded-For (ผู้ใช้ปลอมได้)
// · nginx (scripts/Install_server.sh) ตั้ง X-Real-IP = $remote_addr
// · Vercel ตั้ง X-Real-IP / X-Forwarded-For เป็น IP ผู้ใช้เอง
// · ไม่มี X-Real-IP → ใช้ค่าสุดท้ายของ X-Forwarded-For (proxy ตัวที่เราเชื่อถือเป็นผู้ต่อท้าย)
export function clientIpFrom(headers: Headers): string {
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 64);
  const xff = headers.get("x-forwarded-for");
  if (!xff) return "";
  const parts = xff.split(",").map((s) => s.trim()).filter(Boolean);
  return (parts[parts.length - 1] ?? "").slice(0, 64);
}
