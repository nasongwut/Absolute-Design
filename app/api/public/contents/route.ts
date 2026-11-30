import { listContents } from "@/lib/site/queries";
import { localeOf, ok, param, preflight } from "@/lib/site/http";

// GET /api/public/contents?lang=th|en&category=<id>&page=1&pageSize=12
// เนื้อหาที่เผยแพร่แล้ว ใหม่สุดก่อน (ไม่มี body ในหน้ารายการ)
export async function GET(req: Request) {
  const locale = localeOf(req);
  const { items, ...pagination } = await listContents(locale, {
    category: param(req, "category"),
    page: param(req, "page") ?? undefined,
    pageSize: param(req, "pageSize") ?? undefined,
  });
  return ok(locale, items, { pagination });
}

export const OPTIONS = preflight;
