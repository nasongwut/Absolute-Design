import { getService } from "@/lib/site/queries";
import { decodeParam } from "@/lib/slug";
import { localeOf, notFound, ok, preflight } from "@/lib/site/http";

// GET /api/public/services/<id หรือรหัสบริการ>?lang=th|en
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const locale = localeOf(req);
  const service = await getService(locale, decodeParam((await params).id).slice(0, 200));
  return service ? ok(locale, service) : notFound(locale);
}

export const OPTIONS = preflight;
