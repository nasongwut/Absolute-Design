// ตรวจว่าคำขอ POST มาจากหน้าเว็บของเราเอง (ไม่ใช่ฟอร์ม/สคริปต์จากเว็บอื่นที่เบราว์เซอร์ส่งให้)
// - Sec-Fetch-Site (ถ้ามี) ต้องเป็น same-origin
// - Origin (ถ้ามี) ต้องเป็น host เดียวกับคำขอ (nginx ส่ง Host เดิมต่อมาให้ — proxy_set_header Host $host)
// - requireSignal: ต้องมีอย่างน้อยหนึ่งใน Sec-Fetch-Site / Origin (เบราว์เซอร์ปัจจุบันส่งทั้งคู่กับ fetch POST)
// หมายเหตุ: กันได้เฉพาะเบราว์เซอร์ — สคริปต์ปลอม header ได้ จึงต้องมี rate limit คู่กันเสมอ
export function isSameOrigin(req: Request, { requireSignal = false } = {}): boolean {
  const site = req.headers.get("sec-fetch-site");
  const origin = req.headers.get("origin");
  if (site && site !== "same-origin") return false;
  if (origin) {
    let originHost: string;
    try {
      originHost = new URL(origin).host.toLowerCase();
    } catch {
      return false; // รวมถึง "null" (sandboxed iframe / file://)
    }
    const host = (req.headers.get("host") || new URL(req.url).host).toLowerCase();
    if (originHost !== host) return false;
  }
  if (requireSignal && !site && !origin) return false;
  return true;
}
