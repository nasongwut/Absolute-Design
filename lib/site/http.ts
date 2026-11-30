import { NextResponse } from "next/server";
import { negotiateLocale, toLocale, type Locale } from "@/lib/i18n";

// ภาษาที่ขอ: ?lang=th|en ก่อน ถ้าไม่ส่งมาใช้ภาษาของเบราว์เซอร์ (Accept-Language)
export function localeOf(req: Request): Locale {
  const lang = new URL(req.url).searchParams.get("lang");
  return lang ? toLocale(lang) : negotiateLocale(req.headers.get("accept-language"));
}

// ข้อมูลสาธารณะ อ่านอย่างเดียว: ให้เว็บอื่น/แอปเรียกได้ (CORS) และให้ CDN แคชได้ 60 วินาที
const PUBLIC_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
  Vary: "Accept-Language",
};

export function ok<T>(locale: Locale, data: T, extra?: Record<string, unknown>) {
  return NextResponse.json(
    { locale, ...extra, data },
    { headers: { ...PUBLIC_HEADERS, "Content-Language": locale } }
  );
}

export function notFound(locale: Locale) {
  return NextResponse.json(
    { locale, error: locale === "en" ? "Not found" : "ไม่พบข้อมูล" },
    { status: 404, headers: { ...PUBLIC_HEADERS, "Cache-Control": "no-store" } }
  );
}

export function preflight() {
  return new NextResponse(null, { status: 204, headers: PUBLIC_HEADERS });
}

export const param = (req: Request, key: string) => new URL(req.url).searchParams.get(key);
