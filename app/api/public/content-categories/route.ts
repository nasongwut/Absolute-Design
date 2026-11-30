import { listContentCategories } from "@/lib/site/queries";
import { localeOf, ok, preflight } from "@/lib/site/http";

// GET /api/public/content-categories?lang=th|en — กลุ่มเนื้อหา พร้อมจำนวนที่เผยแพร่แล้ว
export async function GET(req: Request) {
  const locale = localeOf(req);
  return ok(locale, await listContentCategories(locale));
}

export const OPTIONS = preflight;
