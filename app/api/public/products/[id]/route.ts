import { getProduct } from "@/lib/site/queries";
import { decodeParam } from "@/lib/slug";
import { localeOf, notFound, ok, preflight } from "@/lib/site/http";

// GET /api/public/products/<id หรือ SKU>?lang=th|en
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const locale = localeOf(req);
  const product = await getProduct(locale, decodeParam((await params).id).slice(0, 200));
  return product ? ok(locale, product) : notFound(locale);
}

export const OPTIONS = preflight;
