import Link from "next/link";
import { HELP_GROUPS, HELP_TOPICS } from "@/lib/help";

// สารบัญคู่มือ (ด้านข้างหน้าคู่มือ)
export default function HelpNav({ active }: { active?: string }) {
  return (
    <nav aria-label="สารบัญคู่มือ" className="space-y-5">
      {HELP_GROUPS.map((g) => (
        <div key={g}>
          <p className="mb-1.5 px-3 text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-[#53696b]">{g}</p>
          <ul className="space-y-0.5">
            {HELP_TOPICS.filter((t) => t.group === g).map((t) => (
              <li key={t.slug}>
                <Link
                  href={`/ab-admin/help/${t.slug}`}
                  aria-current={active === t.slug ? "page" : undefined}
                  className={`block rounded-xl px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008080] ${
                    active === t.slug ? "bg-[#008080] font-semibold text-white" : "text-[#3d5456] hover:bg-white"
                  }`}
                >
                  {t.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
