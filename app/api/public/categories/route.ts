import { listCategories } from "@/lib/site/queries";
import { localeOf, ok, preflight } from "@/lib/site/http";

// GET /api/public/categories?lang=th|en — กลุ่มสินค้า พร้อมจำนวนสินค้าที่เปิดขาย
export async function GET(req: Request) {
  const locale = localeOf(req);
  return ok(locale, await listCategories(locale));
}

export const OPTIONS = preflight;
