import { randomBytes } from "node:crypto";

// ข้อผิดพลาดของระบบควบคุมบริษัท
// - UserFacingError: ข้อความที่ตั้งใจให้ผู้ใช้เห็น (เช่น ยังไม่เชื่อมต่อ / ไม่พบไฟล์ / ไม่มีสิทธิ์) ส่งกลับได้ตามเดิม
// - error อื่นทั้งหมด (Graph / Chrome / Prisma ...) ห้ามส่งข้อความดิบกลับไปหาผู้ใช้:
//   บันทึกฝั่งเซิร์ฟเวอร์พร้อมรหัสอ้างอิงสั้น ๆ แล้วตอบข้อความทั่วไป + รหัสอ้างอิง

export class UserFacingError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

/** error จาก Microsoft Graph — message ไม่มีเนื้อหาคำตอบของ Graph (เนื้อหาถูก log ไว้แล้ว) */
export class GraphError extends Error {
  constructor(public status: number, public ref: string) {
    super(`Graph ${status}`);
  }
}

export const newRef = () => randomBytes(4).toString("hex");

/** บันทึก error ภายในพร้อมรหัสอ้างอิง (คืนรหัสไว้แสดงผู้ใช้) */
export function logInternal(scope: string, e: unknown, ref = newRef()) {
  console.error(`[control:${scope}] ref=${ref}`, e);
  return ref;
}

/** แปลง error เป็น { message, status } ที่ปลอดภัยสำหรับส่งให้ผู้ใช้ */
export function publicError(scope: string, e: unknown): { message: string; status: number; ref?: string } {
  if (e instanceof UserFacingError) return { message: e.message, status: e.status };
  if (e instanceof GraphError) {
    if (e.status === 404) return { message: "ไม่พบไฟล์ใน SharePoint / OneDrive", status: 404 };
    if (e.status === 401 || e.status === 403)
      return { message: `ไม่มีสิทธิ์เข้าถึงไฟล์ใน SharePoint / OneDrive — ตรวจการตั้งค่าสิทธิ์ของแอป (รหัสอ้างอิง ${e.ref})`, status: 502, ref: e.ref };
    return { message: `ติดต่อ SharePoint / OneDrive ไม่สำเร็จ (รหัสอ้างอิง ${e.ref})`, status: 502, ref: e.ref };
  }
  const ref = logInternal(scope, e);
  return { message: `เกิดข้อผิดพลาดภายในระบบ (รหัสอ้างอิง ${ref})`, status: 500, ref };
}

/** Response JSON ของ error (รูปแบบเดิม { error }) */
export function errorJson(scope: string, e: unknown, extra: Record<string, unknown> = {}) {
  const p = publicError(scope, e);
  return Response.json({ ...extra, error: p.message, ...(p.ref ? { ref: p.ref } : {}) }, { status: p.status });
}
