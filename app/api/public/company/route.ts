import { getCompany } from "@/lib/site/queries";
import { localeOf, notFound, ok, preflight } from "@/lib/site/http";

// GET /api/public/company?lang=th|en — ข้อมูลบริษัท ช่องทางติดต่อ ที่อยู่ แผนที่ เวลาทำการ
export async function GET(req: Request) {
  const locale = localeOf(req);
  const company = await getCompany(locale);
  return company ? ok(locale, company) : notFound(locale);
}

export const OPTIONS = preflight;
