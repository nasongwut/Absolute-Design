import { prisma } from "@/lib/prisma";
import type { SourceType } from "@/lib/analytics/source";

// สรุปสถิติการเข้าชมสำหรับหน้า /ab-admin/stats (นับตามวันเวลาไทย)

const DAY = 86_400_000;
const TZ_OFFSET = 7 * 3_600_000; // Asia/Bangkok
export const RANGES = [7, 30, 90] as const;
export type RangeDays = (typeof RANGES)[number];

/** เที่ยงคืนเวลาไทยของ n วันก่อน */
const startOfDay = (now: number, daysAgo = 0) =>
  new Date(Math.floor((now + TZ_OFFSET) / DAY) * DAY - TZ_OFFSET - daysAgo * DAY);

type Totals = { views: number; visitors: number; visits: number };

async function totals(from: Date, to: Date): Promise<Totals> {
  const [r] = await prisma.$queryRaw<Totals[]>`
    SELECT count(*)::int AS views,
           count(DISTINCT visitor)::int AS visitors,
           count(*) FILTER (WHERE "isEntry")::int AS visits
    FROM page_views WHERE "createdAt" >= ${from} AND "createdAt" < ${to}`;
  return r ?? { views: 0, visitors: 0, visits: 0 };
}

export async function getReport(days: RangeDays) {
  const now = Date.now();
  const from = startOfDay(now, days - 1);
  const to = new Date(now + 60_000);
  const prevFrom = startOfDay(now, 2 * days - 1);

  const [cur, prev, daily, pages, sources, types, devices, langs, campaigns, live] = await Promise.all([
    totals(from, to),
    totals(prevFrom, from),
    prisma.$queryRaw<{ day: string; views: number; visitors: number }[]>`
      SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD') AS day,
             count(*)::int AS views, count(DISTINCT visitor)::int AS visitors
      FROM page_views WHERE "createdAt" >= ${from}
      GROUP BY 1 ORDER BY 1`,
    prisma.$queryRaw<{ path: string; views: number; visitors: number }[]>`
      SELECT path, count(*)::int AS views, count(DISTINCT visitor)::int AS visitors
      FROM page_views WHERE "createdAt" >= ${from}
      GROUP BY path ORDER BY views DESC, path LIMIT 15`,
    prisma.$queryRaw<{ source: string; sourceType: SourceType; visits: number; visitors: number }[]>`
      SELECT source, "sourceType", count(*)::int AS visits, count(DISTINCT visitor)::int AS visitors
      FROM page_views WHERE "createdAt" >= ${from} AND "isEntry"
      GROUP BY source, "sourceType" ORDER BY visits DESC, source LIMIT 15`,
    prisma.$queryRaw<{ sourceType: SourceType; visits: number }[]>`
      SELECT "sourceType", count(*)::int AS visits
      FROM page_views WHERE "createdAt" >= ${from} AND "isEntry"
      GROUP BY 1 ORDER BY visits DESC`,
    prisma.$queryRaw<{ device: string; visitors: number }[]>`
      SELECT device, count(DISTINCT visitor)::int AS visitors
      FROM page_views WHERE "createdAt" >= ${from}
      GROUP BY 1 ORDER BY visitors DESC`,
    prisma.$queryRaw<{ lang: string; views: number }[]>`
      SELECT lang, count(*)::int AS views
      FROM page_views WHERE "createdAt" >= ${from}
      GROUP BY 1 ORDER BY views DESC`,
    prisma.$queryRaw<{ campaign: string; source: string; medium: string; visits: number }[]>`
      SELECT "utmCampaign" AS campaign, "utmSource" AS source, "utmMedium" AS medium, count(*)::int AS visits
      FROM page_views WHERE "createdAt" >= ${from} AND "isEntry" AND ("utmCampaign" <> '' OR "utmSource" <> '')
      GROUP BY 1, 2, 3 ORDER BY visits DESC LIMIT 10`,
    prisma.$queryRaw<{ n: number }[]>`
      SELECT count(DISTINCT visitor)::int AS n FROM page_views WHERE "createdAt" >= ${new Date(now - 5 * 60_000)}`,
  ]);

  // เติมวันที่ไม่มีข้อมูลให้ครบทุกวันในช่วง
  const byDay = new Map(daily.map((d) => [d.day, d]));
  const series = Array.from({ length: days }, (_, i) => {
    const day = new Date(from.getTime() + TZ_OFFSET + i * DAY).toISOString().slice(0, 10);
    const d = byDay.get(day);
    return { day, views: d?.views ?? 0, visitors: d?.visitors ?? 0 };
  });

  return { days, cur, prev, series, pages, sources, types, devices, langs, campaigns, live: live[0]?.n ?? 0 };
}
export type Report = Awaited<ReturnType<typeof getReport>>;

const SECTION: Record<string, string> = {
  about: "เกี่ยวกับเรา",
  products: "สินค้า",
  services: "บริการ",
  portfolio: "ผลงาน",
  news: "บทความและข่าวสาร",
  contact: "ติดต่อเรา",
};

/** ชื่อหน้าที่อ่านง่าย เช่น /th/products/abc → "สินค้า › abc" */
export function pageLabel(path: string) {
  const [, , section, ...rest] = path.split("/");
  if (!section) return "หน้าแรก";
  const name = SECTION[section] ?? section;
  if (!rest.length) return name;
  let tail = rest.join(" › ");
  try {
    tail = decodeURIComponent(tail);
  } catch {
    // ใช้ตามเดิม
  }
  return `${name} › ${tail.replace(/^category › /, "หมวด › ").replace(/^group › /, "กลุ่ม › ")}`;
}
