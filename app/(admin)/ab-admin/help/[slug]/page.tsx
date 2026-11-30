import Link from "next/link";
import { notFound } from "next/navigation";
import { HELP_TOPICS, getHelpTopic } from "@/lib/help";
import HelpArticle from "@/components/admin/HelpArticle";
import HelpNav from "@/components/admin/HelpNav";

export function generateStaticParams() {
  return HELP_TOPICS.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({ params }: PageProps<"/ab-admin/help/[slug]">) {
  const { slug } = await params;
  return { title: `${getHelpTopic(slug)?.title ?? "คู่มือ"} | คู่มือการใช้งาน` };
}

export default async function HelpTopicPage({ params }: PageProps<"/ab-admin/help/[slug]">) {
  const { slug } = await params;
  const topic = getHelpTopic(slug);
  if (!topic) notFound();
  const i = HELP_TOPICS.indexOf(topic);
  const prev = HELP_TOPICS[i - 1];
  const next = HELP_TOPICS[i + 1];

  return (
    <main className="min-h-dvh">
      <div className="mx-auto grid max-w-6xl gap-8 px-5 pb-16 pt-8 md:px-8 md:pt-10 lg:grid-cols-[14rem_1fr]">
        <aside className="hidden lg:block">
          <Link href="/ab-admin/help" className="mb-5 block px-3 text-sm font-semibold text-[#008080] hover:underline">
            ← คู่มือทั้งหมด
          </Link>
          <HelpNav active={topic.slug} />
        </aside>
        <div className="min-w-0">
          <Link href="/ab-admin/help" className="mb-4 inline-block text-sm font-semibold text-[#008080] hover:underline lg:hidden">
            ← คู่มือทั้งหมด
          </Link>
          <HelpArticle topic={topic} />
          <nav className="mt-6 grid gap-3 sm:grid-cols-2" aria-label="หัวข้อก่อนหน้า/ถัดไป">
            {prev ? (
              <Link href={`/ab-admin/help/${prev.slug}`} className="rounded-2xl border border-[#d4e3e3] bg-white p-4 hover:border-[#008080]/40">
                <span className="block text-xs text-[#53696b]">← ก่อนหน้า</span>
                <span className="font-semibold">{prev.title}</span>
              </Link>
            ) : (
              <span />
            )}
            {next && (
              <Link href={`/ab-admin/help/${next.slug}`} className="rounded-2xl border border-[#d4e3e3] bg-white p-4 text-right hover:border-[#008080]/40">
                <span className="block text-xs text-[#53696b]">ถัดไป →</span>
                <span className="font-semibold">{next.title}</span>
              </Link>
            )}
          </nav>
        </div>
      </div>
    </main>
  );
}
