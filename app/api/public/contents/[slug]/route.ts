import { getContent } from "@/lib/site/queries";
import { decodeSlug } from "@/lib/slug";
import { localeOf, notFound, ok, preflight } from "@/lib/site/http";

// GET /api/public/contents/<slug>?lang=th|en — เนื้อหาเต็ม 1 เรื่อง
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const locale = localeOf(req);
  const content = await getContent(locale, decodeSlug((await params).slug).slice(0, 200));
  return content ? ok(locale, content) : notFound(locale);
}

export const OPTIONS = preflight;
