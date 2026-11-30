import { listServices } from "@/lib/site/queries";
import { localeOf, ok, param, preflight } from "@/lib/site/http";

// GET /api/public/services?lang=th|en&group=<groupId> — บริการที่เปิดให้บริการ
export async function GET(req: Request) {
  const locale = localeOf(req);
  return ok(locale, await listServices(locale, { group: param(req, "group") }));
}

export const OPTIONS = preflight;
