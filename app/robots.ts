import type { MetadataRoute } from "next";
import { siteBaseUrl } from "@/lib/site/base-url";

// /robots.txt: ให้ Google เก็บทุกหน้าเว็บ ยกเว้นหลังบ้าน ระบบควบคุมบริษัท และ API แล้วชี้ไปที่ sitemap
// (robots.txt ไม่ใช่การป้องกัน — ทุก path ในนี้ต้องล็อกอินอยู่แล้ว แค่ไม่ให้ search engine เก็บ)
export default async function robots(): Promise<MetadataRoute.Robots> {
  const base = await siteBaseUrl();
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/ab-admin", "/admin-login", "/control-company", "/api/"] }],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
