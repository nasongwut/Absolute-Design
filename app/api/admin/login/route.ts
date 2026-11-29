import { NextResponse } from "next/server";

// ตัวอย่างเบื้องต้น: เปรียบเทียบกับค่าใน .env.local
// ADMIN_EMAIL=admin@example.com
// ADMIN_PASSWORD=รหัสผ่านของคุณ
// ของจริงควรตรวจกับฐานข้อมูล + แฮชรหัสผ่าน (bcrypt/argon2) และใช้ session/JWT ที่ลงลายเซ็น
export async function POST(req: Request) {
  const { email, password } = await req.json().catch(() => ({}));

  if (
    !email ||
    !password ||
    email !== process.env.ADMIN_EMAIL ||
    password !== process.env.ADMIN_PASSWORD
  ) {
    return NextResponse.json(
      { message: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" },
      { status: 401 }
    );
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set("admin_session", "REPLACE_WITH_SIGNED_TOKEN", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
  return res;
}
