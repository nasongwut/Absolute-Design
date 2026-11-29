import { NextResponse, type NextRequest } from "next/server";

// กันหน้าหลังบ้าน: ไม่มี cookie session = ส่งไปหน้าเข้าสู่ระบบ แล้วกลับมาหน้าเดิมหลังล็อกอิน
// (ตรวจว่า session ยังใช้ได้จริงที่ API ทุกตัวผ่าน getAdmin() อีกชั้น)
export function proxy(req: NextRequest) {
  if (req.cookies.get("admin_session")?.value) return NextResponse.next();
  const url = new URL("/admin-login", req.url);
  url.searchParams.set("next", req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/ab-admin", "/ab-admin/:path*"],
};
