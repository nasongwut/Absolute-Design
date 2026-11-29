import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { defaultHours, sanitizeHours, validateHours } from "@/lib/business-hours";

// ตัวอย่างเบื้องต้น: เก็บในหน่วยความจำ (รีสตาร์ทเซิร์ฟเวอร์แล้วข้อมูลหาย)
// ของจริงให้เปลี่ยนไปอ่าน/เขียนฐานข้อมูล และเก็บโลโก้ใน storage (S3, Cloudinary ฯลฯ)
// แล้วบันทึกเฉพาะ URL แทนการเก็บ data URL
let company = {
  nameTh: "",
  nameEn: "",
  taxId: "",
  branch: "สำนักงานใหญ่",
  phone: "",
  email: "",
  website: "",
  lineId: "",
  whatsapp: "",
  wechat: "",
  address: "",
  province: "",
  postalCode: "",
  latitude: "", // พิกัดหมุด Google Maps (เก็บเป็นข้อความ ว่าง = ยังไม่ปักหมุด)
  longitude: "",
  // hours: defaultHours(), // เวลาทำการ จันทร์ → อาทิตย์
  hoursNote: "",
  logo: "",
};

async function isAdmin() {
  const store = await cookies();
  // TODO: ตรวจ session/JWT จริง
  return Boolean(store.get("admin_session")?.value);
}

export async function GET() {
  if (!(await isAdmin()))
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  return NextResponse.json(company);
}

export async function PUT(req: Request) {
  if (!(await isAdmin()))
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  if (!body || typeof body.nameTh !== "string" || !body.nameTh.trim())
    return NextResponse.json({ message: "กรุณากรอกชื่อบริษัท" }, { status: 400 });
  if (body.taxId && !/^\d{13}$/.test(body.taxId))
    return NextResponse.json({ message: "เลขภาษีไม่ถูกต้อง" }, { status: 400 });

  const lat = String(body.latitude ?? "");
  const lng = String(body.longitude ?? "");
  if ((lat === "") !== (lng === ""))
    return NextResponse.json({ message: "กรุณากรอกพิกัดให้ครบทั้งละติจูดและลองจิจูด" }, { status: 400 });
  if (lat !== "" && (!(Math.abs(Number(lat)) <= 90) || !(Math.abs(Number(lng)) <= 180)))
    return NextResponse.json({ message: "พิกัดไม่ถูกต้อง" }, { status: 400 });
  const compact = String(body.whatsapp ?? "").replace(/[\s-]/g, "");
  if (compact && !/^\+?\d{8,15}$/.test(compact))
    return NextResponse.json({ message: "เบอร์ WhatsApp ไม่ถูกต้อง" }, { status: 400 });
  if (body.wechat && !/^[A-Za-z][\w-]{5,19}$/.test(String(body.wechat)))
    return NextResponse.json({ message: "WeChat ID ไม่ถูกต้อง" }, { status: 400 });

  const rawHours = body.hours === undefined ? company.hours : body.hours;
  const hoursError = validateHours(rawHours);
  if (hoursError) return NextResponse.json({ message: hoursError }, { status: 400 });
  if (String(body.hoursNote ?? "").length > 200)
    return NextResponse.json({ message: "หมายเหตุเวลาทำการยาวเกิน 200 ตัวอักษร" }, { status: 400 });

  company = {
    ...company,
    ...Object.fromEntries(
      Object.keys(company)
        .filter((k) => k !== "hours")
        .map((k) => [k, String(body[k] ?? "")])
    ),
    // hours: sanitizeHours(rawHours),
  };
  return NextResponse.json(company);
}