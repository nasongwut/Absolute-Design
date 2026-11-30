import Link from "next/link";
import { HELP_GROUPS, HELP_TOPICS } from "@/lib/help";

export const metadata = { title: "คู่มือการใช้งาน" };

// คู่มือการใช้งานหลังบ้าน (เนื้อหาอยู่ที่ lib/help.ts)
export default function HelpIndexPage() {
  return (
    <main className="min-h-dvh">
      <div className="mx-auto max-w-6xl px-5 pb-16 pt-8 md:px-8 md:pt-10">
        <header className="mb-8 rounded-3xl bg-gradient-to-br from-[#008080] via-[#066a6a] to-[#064f4f] px-6 py-7 text-white shadow-[0_20px_40px_-24px_rgba(6,79,79,0.8)] md:px-8">
          <span className="mb-4 block h-1 w-12 rounded-full bg-[#ffd866]" aria-hidden="true" />
          <h1 className="text-3xl font-semibold">คู่มือการใช้งาน</h1>
          <p className="mt-2 max-w-2xl text-[#cdeaea]">
            วิธีใช้หลังบ้านทีละหน้า ตั้งแต่ตอบข้อความลูกค้า เพิ่มสินค้าและผลงาน ไปจนถึงแก้ข้อความบนเว็บไซต์ · ทุกหน้าในหลังบ้านมีปุ่ม{" "}
            <strong className="text-white">วิธีใช้หน้านี้</strong> ที่เมนูซ้ายด้านล่าง
          </p>
        </header>
        {HELP_GROUPS.map((g) => (
          <section key={g} className="mb-8" aria-labelledby={`g-${g}`}>
            <h2 id={`g-${g}`} className="mb-3 text-lg font-semibold">
              {g}
            </h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {HELP_TOPICS.filter((t) => t.group === g).map((t) => (
                <li key={t.slug}>
                  <Link
                    href={`/ab-admin/help/${t.slug}`}
                    className="group flex h-full flex-col rounded-2xl border border-[#d4e3e3] bg-white p-5 shadow-[0_1px_3px_rgba(16,41,43,0.06)] transition-all hover:-translate-y-0.5 hover:border-[#008080]/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/30"
                  >
                    <span className="font-semibold text-[#10292b] group-hover:text-[#008080]">{t.title}</span>
                    <span className="mt-1.5 text-sm leading-relaxed text-[#53696b]">{t.summary}</span>
                    <span className="mt-auto pt-4 text-sm font-semibold text-[#008080]">อ่านวิธีใช้ →</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
