import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LOCALE, isLocale, negotiateLocale } from "@/lib/i18n";

const LOCALE_COOKIE = "NEXT_LOCALE";

// ภาษาที่ควรใช้: ที่เคยเลือกไว้ (cookie) หรือภาษาของเบราว์เซอร์
function preferredLocale(req: NextRequest) {
  const saved = req.cookies.get(LOCALE_COOKIE)?.value;
  return isLocale(saved) ? saved : negotiateLocale(req.headers.get("accept-language")) ?? DEFAULT_LOCALE;
}

// ---- กัน CSRF สำหรับ API หลังบ้าน / ระบบควบคุมบริษัท (M-04) ----
// คำขอที่เปลี่ยนข้อมูล (ไม่ใช่ GET/HEAD/OPTIONS) ต้องมาจากหน้าเว็บนี้เท่านั้น
// · Origin (ถ้ามี) ต้องเป็นโดเมนเดียวกัน · Sec-Fetch-Site (ถ้ามี) ต้องเป็น same-origin หรือ none
// · มี body ต้องเป็น application/json หรือ multipart/form-data (ฟอร์ม HTML ข้ามเว็บส่ง JSON ไม่ได้)
// server action (POST ไปที่ URL ของหน้า) ไม่ผ่านตรงนี้ — Next ตรวจ Origin ของ server action เองอยู่แล้ว
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const isProtectedApi = (p: string) =>
  p === "/api/admin" || p.startsWith("/api/admin/") || p === "/api/control-company" || p.startsWith("/api/control-company/");

type HostPort = { hostname: string; port: string };

/** แยก "host[:port]" → { hostname, port } (port = "" ถ้าไม่ได้ระบุ) */
function splitHost(value: string): HostPort | null {
  try {
    const u = new URL(`http://${value.trim()}`);
    // URL ตัด port ค่าเริ่มต้นของ http (80) ทิ้ง → อ่านจากข้อความเดิมแทน
    const m = /:(\d+)$/.exec(value.trim());
    return { hostname: u.hostname.toLowerCase(), port: m ? m[1] : "" };
  } catch {
    return null;
  }
}

/** origin ของ SITE_URL (เช่น https://example.com:8443) — null ถ้าไม่ได้ตั้ง */
function siteOrigin() {
  const v = process.env.SITE_URL;
  if (!v) return null;
  try {
    return new URL(v).origin.toLowerCase();
  } catch {
    return null;
  }
}

// Origin ตรงกับ Host / X-Forwarded-Host หรือไม่
// · เทียบ hostname เสมอ · เทียบ port เฉพาะเมื่อ Host ระบุ port มา
//   (nginx ที่ตั้ง proxy_set_header Host $host จะตัด port ทิ้ง — เปิดเว็บที่ port อื่นต้องไม่ถูกปฏิเสธ)
// · หรือเท่ากับ origin ของ SITE_URL (ถ้าตั้งไว้)
function originAllowed(req: NextRequest, origin: string) {
  let o: URL;
  try {
    o = new URL(origin);
  } catch {
    return false;
  }
  if (o.protocol !== "https:" && o.protocol !== "http:") return false;
  const site = siteOrigin();
  if (site && o.origin.toLowerCase() === site) return true;
  const oHost = o.hostname.toLowerCase();
  const oPort = o.port || (o.protocol === "https:" ? "443" : "80");
  const h = req.headers;
  const candidates = [h.get("host"), h.get("x-forwarded-host")?.split(",")[0], req.nextUrl.host]
    .filter((v): v is string => !!v && !!v.trim())
    .map(splitHost)
    .filter((v): v is HostPort => !!v);
  return candidates.some((c) => c.hostname === oHost && (!c.port || c.port === oPort));
}

function csrfRejected(req: NextRequest): string | null {
  if (SAFE_METHODS.has(req.method)) return null;
  const h = req.headers;
  const site = h.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return "cross-site";
  const origin = h.get("origin");
  if (origin) {
    if (origin === "null" || !originAllowed(req, origin)) return "origin";
  }
  const hasBody = Number(h.get("content-length") ?? "0") > 0 || h.has("transfer-encoding");
  const type = (h.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if ((hasBody || type) && type !== "application/json" && type !== "multipart/form-data") return "content-type";
  return null;
}

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  if (isProtectedApi(pathname)) {
    if (csrfRejected(req))
      return NextResponse.json({ message: "คำขอถูกปฏิเสธ: ต้องส่งจากหน้าเว็บนี้เท่านั้น" }, { status: 403 });
    // path ของคำขอ สำหรับบันทึก audit "authz.denied" (lib/admin-api.ts) — เขียนทับค่าที่ผู้ใช้ส่งมาเสมอ
    const fwd = new Headers(req.headers);
    fwd.set("x-admin-path", pathname.slice(0, 200));
    return NextResponse.next({ request: { headers: fwd } });
  }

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
  // + API หลังบ้าน / ระบบควบคุมบริษัท (ตรวจ CSRF เท่านั้น ไม่ redirect)
  matcher: [
    "/((?!api/|admin-login|media/|_next/|site/|favicon\\.ico|sitemap\\.xml|robots\\.txt).*)",
    "/api/admin/:path*",
    "/api/control-company/:path*",
  ],
};
