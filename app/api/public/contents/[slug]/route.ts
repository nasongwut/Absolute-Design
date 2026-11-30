import { getContent } from "@/lib/site/queries";
import { localeOf, notFound, ok, preflight } from "@/lib/site/http";

// GET /api/public/contents/<slug>?lang=th|en — เนื้อหาเต็ม 1 เรื่อง
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const locale = localeOf(req);
  const content = await getContent(locale, decodeURIComponent((await params).slug));
  return content ? ok(locale, content) : notFound(locale);
}

export const OPTIONS = preflight;
