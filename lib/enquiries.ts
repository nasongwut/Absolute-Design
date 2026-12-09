// ข้อความจากแบบฟอร์มติดต่อ: ข้อจำกัดไฟล์แนบ (ตรงกับข้อความบนหน้าเว็บ — lib/cms/pages.ts contactForm.filesLimit)
// ไฟล์ส่งแบบ base64 ใน JSON (ใหญ่ขึ้น ~4/3): รวม 13 MB → body ~17.4 MB ต่ำกว่า client_max_body_size ของ nginx (20 MB)
// ถ้าจะเพิ่มขนาด ต้องเพิ่ม client_max_body_size ใน nginx ให้ ≥ maxTotalBytes × 4/3 + 1 MB ด้วย
export const ENQUIRY_LIMITS = {
  maxFiles: 6,
  maxFileBytes: 10 * 1024 * 1024,
  maxTotalBytes: 13 * 1024 * 1024,
  types: ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/webm", "video/quicktime"],
};

// ขั้นตอนการดำเนินงาน (เรียงตามลำดับงาน) — ต้องตรงกับ enum EnquiryStatus ใน prisma/schema.prisma
export const ENQUIRY_STEPS = ["new", "reviewing", "contacted", "quoted", "in_progress", "done"] as const;
export const ENQUIRY_STATUSES = [...ENQUIRY_STEPS, "cancelled"] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];
export const isEnquiryStatus = (v: unknown): v is EnquiryStatus =>
  typeof v === "string" && (ENQUIRY_STATUSES as readonly string[]).includes(v);

export const ENQUIRY_STATUS: Record<EnquiryStatus, { label: string; hint: string; cls: string }> = {
  new: { label: "ใหม่", hint: "ยังไม่มีใครเปิดอ่าน", cls: "bg-[#fff4d6] text-[#7a5300]" },
  reviewing: { label: "กำลังพิจารณา", hint: "อ่านแล้ว กำลังประเมินงาน", cls: "bg-[#dfeafb] text-[#174d9c]" },
  contacted: { label: "ติดต่อลูกค้าแล้ว", hint: "โทร/ส่งข้อความหาลูกค้าแล้ว", cls: "bg-[#e7e3f8] text-[#4b3a9c]" },
  quoted: { label: "เสนอราคาแล้ว", hint: "ส่งใบเสนอราคา รอลูกค้าตอบรับ", cls: "bg-[#fde7d9] text-[#8a3d0f]" },
  in_progress: { label: "กำลังดำเนินงาน", hint: "ลูกค้าตกลง กำลังซ่อม/ติดตั้ง", cls: "bg-[#d9f0f0] text-[#005c5c]" },
  done: { label: "เสร็จสิ้น", hint: "ส่งมอบงานแล้ว", cls: "bg-[#ddf3e5] text-[#1b6e3c]" },
  cancelled: { label: "ยกเลิก", hint: "ไม่ดำเนินการต่อ", cls: "bg-[#eceff1] text-[#5b6b78]" },
};

// สถานะที่ยังต้องติดตาม (แสดงในหน้าภาพรวม)
export const ENQUIRY_OPEN: EnquiryStatus[] = ["new", "reviewing", "contacted", "quoted", "in_progress"];

export type EnquiryEvent = { id: string; status: EnquiryStatus; note: string; byName: string; createdAt: string };

export type EnquiryFileMeta = { id: string; name: string; mime: string; size: number };
export type Enquiry = {
  id: string;
  name: string;
  phone: string;
  topic: string;
  message: string;
  locale: string;
  status: EnquiryStatus;
  note: string;
  createdAt: string;
  updatedAt: string;
  files: EnquiryFileMeta[];
  events: EnquiryEvent[];
};
