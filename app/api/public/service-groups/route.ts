import { listServiceGroups } from "@/lib/site/queries";
import { localeOf, ok, preflight } from "@/lib/site/http";

// GET /api/public/service-groups?lang=th|en — กลุ่มการให้บริการ พร้อมจำนวนบริการที่เปิดอยู่
export async function GET(req: Request) {
  const locale = localeOf(req);
  return ok(locale, await listServiceGroups(locale));
}

export const OPTIONS = preflight;
