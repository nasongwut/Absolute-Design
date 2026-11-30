import { getService } from "@/lib/site/queries";
import { localeOf, notFound, ok, preflight } from "@/lib/site/http";

// GET /api/public/services/<id หรือรหัสบริการ>?lang=th|en
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const locale = localeOf(req);
  const service = await getService(locale, decodeURIComponent((await params).id));
  return service ? ok(locale, service) : notFound(locale);
}

export const OPTIONS = preflight;
