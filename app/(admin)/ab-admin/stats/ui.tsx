import type { SourceType } from "@/lib/analytics/source";

// ส่วนที่ใช้ร่วมกันของหน้าสถิติ (ภาพรวม + รายละเอียดหน้า)

export const nf = new Intl.NumberFormat("th-TH");
export const card = "rounded-2xl border border-[#d4e3e3] bg-white shadow-[0_1px_3px_rgba(16,41,43,0.06)]";
export const dayFmt = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", timeZone: "UTC" });
export const timeFmt = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });

export const TYPE_COLOR: Record<SourceType, string> = {
  search: "bg-[#008080]",
  social: "bg-[#3b82c4]",
  ai: "bg-[#8a5cc2]",
  referral: "bg-[#e0a526]",
  campaign: "bg-[#d0613b]",
  direct: "bg-[#9cbfbf]",
};

/** ลิงก์ไปหน้ารายละเอียดสถิติของหน้านั้น */
export const detailHref = (days: number, path: string) => `/ab-admin/stats?days=${days}&path=${encodeURIComponent(path)}`;

export function Bar({ value, max, cls = "bg-[#b3dede]" }: { value: number; max: number; cls?: string }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-[#eef5f5]" aria-hidden="true">
      <div className={`h-full rounded-full ${cls}`} style={{ width: `${max ? Math.max(2, (value / max) * 100) : 0}%` }} />
    </div>
  );
}

/** กราฟแท่งรายวัน (ผู้เข้าชม) */
export function DailyChart({ series, days }: { series: { day: string; views: number; visitors: number }[]; days: number }) {
  const maxDay = Math.max(1, ...series.map((d) => d.visitors));
  const labelEvery = days <= 7 ? 1 : days <= 30 ? 5 : 15;
  return (
    <>
      <ul className="mt-5 flex h-48 items-end gap-px border-b border-[#9cbfbf] sm:gap-1" aria-label="กราฟแท่งผู้เข้าชมรายวัน">
        {series.map((d, i) => (
          <li key={d.day} className="flex h-full flex-1 flex-col justify-end" title={`${dayFmt.format(new Date(d.day))}: ผู้เข้าชม ${d.visitors} · เปิด ${d.views} หน้า`}>
            <div
              className={`rounded-t ${i === series.length - 1 ? "bg-[#008080]" : "bg-[#b3dede]"}`}
              style={{ height: `${(d.visitors / maxDay) * 92}%`, minHeight: d.visitors ? 2 : 0 }}
            />
          </li>
        ))}
      </ul>
      <ul className="mt-2 flex gap-px text-xs text-[#53696b] sm:gap-1" aria-hidden="true">
        {series.map((d, i) => (
          <li key={d.day} className="flex-1 overflow-visible whitespace-nowrap text-center">
            {(series.length - 1 - i) % labelEvery === 0 ? dayFmt.format(new Date(d.day)) : ""}
          </li>
        ))}
      </ul>
    </>
  );
}
