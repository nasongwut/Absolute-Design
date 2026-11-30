import type { MetadataRoute } from "next";
import { siteBaseUrl } from "@/lib/site/base-url";

// /robots.txt: ให้ Google เก็บทุกหน้าเว็บ ยกเว้นหลังบ้านและ API แล้วชี้ไปที่ sitemap
export default async function robots(): Promise<MetadataRoute.Robots> {
  const base = await siteBaseUrl();
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/ab-admin", "/admin-login", "/api/"] }],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
