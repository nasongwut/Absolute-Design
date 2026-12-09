import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { COMPANY_TAG } from "@/lib/site/cached";
import { actorOf, adminApi } from "@/lib/admin-api";
import { audit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { sanitizeHours, validateHours } from "@/lib/business-hours";
import type { CompanySetting } from "@/generated/prisma/client";

// ตั้งค่าบริษัทมีแถวเดียว (id = 1) ในตาราง company_settings
const ID = 1;

const TEXT_FIELDS = [
  "nameTh",
  "nameEn",
  "taxId",
  "branch",
  "phone",
  "email",
  "website",
  "lineId",
  "whatsapp",
  "wechat",
  "address",
  "addressEn",
  "province",
  "postalCode",
  "hoursNote",
  "hoursNoteEn",
] as const;

// รูปแบบที่หน้าเว็บใช้: พิกัดเป็นข้อความ ("" = ยังไม่ปักหมุด) และโลโก้ชื่อ logo
function toApi(c: CompanySetting) {
  return {
    ...Object.fromEntries(TEXT_FIELDS.map((k) => [k, c[k]])),
    latitude: c.latitude === null ? "" : String(c.latitude),
    longitude: c.longitude === null ? "" : String(c.longitude),
    hours: sanitizeHours(c.hours),
    logo: c.logoUrl,
  };
}

const getCompany = () =>
  prisma.companySetting.upsert({ where: { id: ID }, update: {}, create: { id: ID } });

export async function GET() {
  const auth = await adminApi("company", "view");
  if (auth.denied) return auth.denied;
  return NextResponse.json(toApi(await getCompany()));
}

export async function PUT(req: Request) {
  const auth = await adminApi("company", "edit");
  if (auth.denied) return auth.denied;
  const bad = (message: string) => NextResponse.json({ message }, { status: 400 });

  const body = await req.json().catch(() => null);
  if (!body || typeof body.nameTh !== "string" || !body.nameTh.trim())
    return bad("กรุณากรอกชื่อบริษัท");
  if (body.taxId && !/^\d{13}$/.test(body.taxId)) return bad("เลขภาษีไม่ถูกต้อง");

  const lat = String(body.latitude ?? "");
  const lng = String(body.longitude ?? "");
  if ((lat === "") !== (lng === "")) return bad("กรุณากรอกพิกัดให้ครบทั้งละติจูดและลองจิจูด");
  if (lat !== "" && (!(Math.abs(Number(lat)) <= 90) || !(Math.abs(Number(lng)) <= 180)))
    return bad("พิกัดไม่ถูกต้อง");
  const compact = String(body.whatsapp ?? "").replace(/[\s-]/g, "");
  if (compact && !/^\+?\d{8,15}$/.test(compact)) return bad("เบอร์ WhatsApp ไม่ถูกต้อง");
  if (body.wechat && !/^[A-Za-z][\w-]{5,19}$/.test(String(body.wechat)))
    return bad("WeChat ID ไม่ถูกต้อง");

  const current = await getCompany();
  // หน้าตั้งค่าแบบย่อไม่ได้ส่ง hours มา ให้ใช้ค่าเดิม
  const rawHours = body.hours === undefined ? sanitizeHours(current.hours) : body.hours;
  const hoursError = validateHours(rawHours);
  if (hoursError) return bad(hoursError);
  if (String(body.hoursNote ?? "").length > 200 || String(body.hoursNoteEn ?? "").length > 200)
    return bad("หมายเหตุเวลาทำการยาวเกิน 200 ตัวอักษร");
  const logo = String(body.logo ?? "");
  if (logo.length > 1.5 * 1024 * 1024) return bad("ไฟล์โลโก้ใหญ่เกินไป");

  // ฟิลด์ที่ไม่ได้ส่งมาใช้ค่าเดิม
  const text = Object.fromEntries(
    TEXT_FIELDS.map((k) => [k, body[k] === undefined ? current[k] : String(body[k])])
  ) as Record<(typeof TEXT_FIELDS)[number], string>;

  const saved = await prisma.companySetting.update({
    where: { id: ID },
    data: {
      ...text,
      ...(body.latitude === undefined && body.longitude === undefined
        ? {}
        : { latitude: lat === "" ? null : Number(lat), longitude: lng === "" ? null : Number(lng) }),
      hours: sanitizeHours(rawHours),
      logoUrl: body.logo === undefined ? current.logoUrl : logo,
    },
  });
  // บันทึกเฉพาะชื่อฟิลด์ที่เปลี่ยน (ไม่เก็บค่า/โลโก้ ลง log)
  const changed = [
    ...TEXT_FIELDS.filter((k) => current[k] !== saved[k]),
    ...(current.latitude !== saved.latitude || current.longitude !== saved.longitude ? ["location"] : []),
    ...(JSON.stringify(current.hours) !== JSON.stringify(saved.hours) ? ["hours"] : []),
    ...(current.logoUrl !== saved.logoUrl ? ["logo"] : []),
  ];
  await audit("company.update", { actor: actorOf(auth.admin), target: "company_settings", detail: { changed } });
  revalidateTag(COMPANY_TAG, { expire: 0 }); // หน้าเว็บแสดงข้อมูลใหม่ทันที
  return NextResponse.json(toApi(saved));
}
