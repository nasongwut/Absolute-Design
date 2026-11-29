// ชนิดข้อมูลและการตรวจสอบบริการ/กลุ่มการให้บริการ ใช้ร่วมกันทั้งหน้าเว็บ (client) และ API (server)
import { MAX_IMAGE_BYTES } from "./products";

export type Service = {
  id: string;
  code: string; // รหัสบริการ เช่น SV-INSTALL
  name: string;
  description: string;
  price: number; // บาท ทศนิยมไม่เกิน 2 ตำแหน่ง
  durationMin: number; // ระยะเวลาโดยประมาณ (นาที) 0 = ไม่ระบุ
  imageUrl: string;
  isActive: boolean; // false = ปิดให้บริการชั่วคราว
  groupId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ServiceGroup = {
  id: string;
  name: string;
  description: string;
  createdAt: string;
};

export type ServiceGroupWithCount = ServiceGroup & { serviceCount: number };

export type ServiceInput = Pick<
  Service,
  "code" | "name" | "description" | "price" | "durationMin" | "imageUrl" | "isActive" | "groupId"
>;

type Result<T> = { ok: true; data: T } | { ok: false; message: string };

const CODE = /^[A-Za-z0-9][A-Za-z0-9._-]{1,39}$/;

export function parseServiceInput(body: Record<string, unknown>): Result<ServiceInput> {
  const name = String(body.name ?? "").trim();
  const code = String(body.code ?? "").trim().toUpperCase();
  const description = String(body.description ?? "").trim();
  const imageUrl = String(body.imageUrl ?? "").trim();
  const price = Number(body.price);
  const durationMin =
    body.durationMin === undefined || body.durationMin === "" ? 0 : Number(body.durationMin);
  const groupId = typeof body.groupId === "string" && body.groupId !== "" ? body.groupId : null;

  if (!name) return { ok: false, message: "กรุณากรอกชื่อบริการ" };
  if (name.length > 120) return { ok: false, message: "ชื่อบริการยาวเกิน 120 ตัวอักษร" };
  if (!CODE.test(code))
    return { ok: false, message: "รหัสบริการต้องมี 2–40 ตัว ใช้ได้เฉพาะ A–Z, 0–9, จุด, ขีด และขีดล่าง" };
  if (body.price === "" || !Number.isFinite(price) || price < 0)
    return { ok: false, message: "ค่าบริการต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป" };
  if (Math.abs(Math.round(price * 100) - price * 100) > 1e-6)
    return { ok: false, message: "ค่าบริการมีทศนิยมได้ไม่เกิน 2 ตำแหน่ง" };
  if (price > 9_999_999_999) return { ok: false, message: "ค่าบริการสูงเกินไป" };
  if (!Number.isInteger(durationMin) || durationMin < 0 || durationMin > 60 * 24 * 30)
    return { ok: false, message: "ระยะเวลาต้องเป็นจำนวนนาทีเต็ม ตั้งแต่ 0 ถึง 43,200 (30 วัน)" };
  if (description.length > 2000) return { ok: false, message: "รายละเอียดยาวเกิน 2,000 ตัวอักษร" };
  if (imageUrl && !/^(https?:\/\/|data:image\/(png|jpeg|webp);base64,)/.test(imageUrl))
    return { ok: false, message: "รูปบริการต้องเป็นลิงก์ http(s) หรือไฟล์ PNG, JPG, WebP" };
  if (imageUrl.startsWith("data:") && imageUrl.length > MAX_IMAGE_BYTES * 1.37 + 100)
    return { ok: false, message: "รูปบริการต้องไม่เกิน 1 MB" };

  return {
    ok: true,
    data: { name, code, description, price, durationMin, imageUrl, isActive: body.isActive !== false, groupId },
  };
}

export function parseServiceGroupInput(
  body: Record<string, unknown>
): Result<Pick<ServiceGroup, "name" | "description">> {
  const name = String(body.name ?? "").trim();
  const description = String(body.description ?? "").trim();
  if (!name) return { ok: false, message: "กรุณากรอกชื่อกลุ่มการให้บริการ" };
  if (name.length > 60) return { ok: false, message: "ชื่อกลุ่มยาวเกิน 60 ตัวอักษร" };
  if (description.length > 300) return { ok: false, message: "คำอธิบายยาวเกิน 300 ตัวอักษร" };
  return { ok: true, data: { name, description } };
}

// 90 → "1 ชม. 30 นาที", 0 → "ไม่ระบุ"
export function formatDuration(min: number): string {
  if (!min) return "ไม่ระบุ";
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  const m = min % 60;
  return [d && `${d} วัน`, h && `${h} ชม.`, m && `${m} นาที`].filter(Boolean).join(" ");
}
