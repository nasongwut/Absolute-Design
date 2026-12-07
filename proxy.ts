import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LOCALE, isLocale, negotiateLocale } from "@/lib/i18n";

const LOCALE_COOKIE = "NEXT_LOCALE";

// ภาษาที่ควรใช้: ที่เคยเลือกไว้ (cookie) หรือภาษาของเบราว์เซอร์
function preferredLocale(req: NextRequest) {
  const saved = req.cookies.get(LOCALE_COOKIE)?.value;
  return isLocale(saved) ? saved : negotiateLocale(req.headers.get("accept-language")) ?? DEFAULT_LOCALE;
}

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  // หลังบ้าน: ไม่มี cookie session = ส่งไปหน้าเข้าสู่ระบบ แล้วกลับมาหน้าเดิมหลังล็อกอิน
  // (ตรวจว่า session ยังใช้ได้จริงที่ API ทุกตัวผ่าน getAdmin() อีกชั้น)
  if (pathname === "/ab-admin" || pathname.startsWith("/ab-admin/")) {
    if (req.cookies.get("admin_session")?.value) return NextResponse.next();
    const url = new URL("/admin-login", req.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }

  // ระบบควบคุมบริษัท: ต้องเข้าสู่ระบบหลังบ้านก่อน (ตรวจสิทธิ์จริงในหน้า / action / API อีกชั้น)
  if (pathname === "/control-company" || pathname.startsWith("/control-company/")) {
    if (req.cookies.get("admin_session")?.value) return NextResponse.next();
    const url = new URL("/admin-login", req.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }

  const first = pathname.split("/")[1] ?? "";

  // หน้าเว็บที่มีภาษาแล้ว (/th/..., /en/...): จำภาษาที่เลือกไว้ 1 ปี
  if (isLocale(first)) {
    const res = NextResponse.next();
    if (req.cookies.get(LOCALE_COOKIE)?.value !== first)
      res.cookies.set(LOCALE_COOKIE, first, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    return res;
  }

  // ไฟล์ที่ไม่มีอยู่ (เช่น /sw.js ที่เบราว์เซอร์/ส่วนขยายลองเรียก): ตอบ 404 ทันที ไม่ส่งเข้า layout ของเว็บ
  if (first.includes(".")) return new NextResponse(null, { status: 404 });

  // หน้าที่ยังไม่มีภาษา เช่น / หรือ /about → /th หรือ /en ตามภาษาที่เหมาะสม
  return NextResponse.redirect(new URL(`/${preferredLocale(req)}${pathname === "/" ? "" : pathname}${search}`, req.url));
}

export const config = {
  // ทุก path ยกเว้น API, หน้าเข้าสู่ระบบ, ไฟล์ของ Next.js และไฟล์ใน public ที่ใช้อยู่
  matcher: ["/((?!api/|admin-login|media/|_next/|site/|favicon\\.ico|sitemap\\.xml|robots\\.txt).*)"],
};
