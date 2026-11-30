import Link from "next/link";
import type { PublicService, PublicServiceGroup } from "@/lib/site/services";

// การ์ดบริการ + ปุ่มกลุ่มบริการ (หน้าบริการ, หน้ากลุ่มบริการ, บริการอื่นในกลุ่มเดียวกัน)
const c = { "data-astro-cid-vi4kiwfv": "" };

export function ServiceGroupChips({
  groups,
  base,
  active,
  allText,
}: {
  groups: PublicServiceGroup[];
  base: string; // /th/services
  active?: string; // slug ของกลุ่มที่เปิดอยู่
  allText: string;
}) {
  if (!groups.length) return null;
  const chip = (on: boolean) =>
    `rounded-xl border px-4 py-2 text-sm font-bold transition-colors ${on ? "border-[#008080] bg-[#008080] text-white" : "border-slate-200 bg-white text-slate-700 hover:border-[#008080] hover:text-[#008080]"}`;
  return (
    <nav className="flex flex-wrap justify-center gap-2 mb-8" aria-label={allText} {...c}>
      <Link href={base} className={chip(!active)} aria-current={!active ? "page" : undefined} {...c}>
        {allText}
      </Link>
      {groups.map((g) => (
        <Link key={g.id} href={`${base}/group/${g.slug}`} className={chip(active === g.slug)} aria-current={active === g.slug ? "page" : undefined} {...c}>
          {g.name} <span className="opacity-70">({g.count})</span>
        </Link>
      ))}
    </nav>
  );
}

export function ServiceCards({ services, base, details }: { services: PublicService[]; base: string; details: string }) {
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5" {...c}>
      {services.map((s) => (
        <Link
          key={s.id}
          href={`${base}/${s.slug}`}
          className="service-card group flex flex-col rounded-2xl border border-slate-200 bg-white overflow-hidden hover:border-[#008080]/40 hover:shadow-lg transition-all"
          {...c}
        >
          {s.image && (
            // eslint-disable-next-line @next/next/no-img-element -- รูปบริการจากหลังบ้าน
            <img src={s.image} alt="" loading="lazy" className="w-full aspect-video object-cover bg-slate-100" {...c} />
          )}
          <div className="flex flex-1 flex-col p-5" {...c}>
            {s.groupName && (
              <span className="text-xs font-bold text-[#008080] mb-2" {...c}>
                {s.groupName}
              </span>
            )}
            <h3 className="text-lg font-bold text-slate-900 group-hover:text-[#008080] mb-2" {...c}>
              {s.name}
            </h3>
            {s.description && (
              <p className="text-sm text-slate-600 leading-relaxed line-clamp-3 mb-4" {...c}>
                {s.description}
              </p>
            )}
            <span className="mt-auto text-sm font-bold text-[#008080]" {...c}>
              {details}
            </span>
          </div>
        </Link>
      ))}
    </div>
  );
}
