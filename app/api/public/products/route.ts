import { listProducts } from "@/lib/site/queries";
import { localeOf, ok, param, preflight } from "@/lib/site/http";

// GET /api/public/products?lang=th|en&category=<categoryId> — สินค้าที่เปิดขาย
export async function GET(req: Request) {
  const locale = localeOf(req);
  return ok(locale, await listProducts(locale, { category: param(req, "category") }));
}

export const OPTIONS = preflight;
