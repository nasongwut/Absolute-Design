import { NextResponse } from "next/server";
import { cookies } from "next/headers";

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
  address: "",
  province: "",
  postalCode: "",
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

  company = {
    ...company,
    ...Object.fromEntries(
      Object.keys(company).map((k) => [k, String(body[k] ?? "")])
    ),
  };
  return NextResponse.json(company);
}