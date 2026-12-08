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

type VisitRow = { visitor: string; path: string; isEntry: boolean; source: string; sourceType: SourceType; device: string; createdAt: Date };
export type Visit = { start: string; end: string; source: string; sourceType: SourceType; device: string; paths: string[] };

/** ต่อการเปิดหน้าเป็น "การเข้าชมแต่ละครั้ง" (ผู้เข้าชมเดียวกัน เริ่มใหม่เมื่อเป็นหน้าแรก หรือห่างกันเกิน 30 นาที) ล่าสุดก่อน */
function toVisits(rowsDesc: VisitRow[]): Visit[] {
  const open = new Map<string, Visit & { last: number }>();
  const done: Visit[] = [];
  for (const r of [...rowsDesc].reverse()) {
    const t = r.createdAt.getTime();
    let v = open.get(r.visitor);
    if (!v || r.isEntry || t - v.last > 30 * 60_000) {
      if (v) done.push(v);
      v = { start: r.createdAt.toISOString(), end: r.createdAt.toISOString(), source: r.source, sourceType: r.sourceType, device: r.device, paths: [], last: t };
      open.set(r.visitor, v);
    }
    if (v.paths[v.paths.length - 1] !== r.path) v.paths.push(r.path); // รีเฟรชหน้าเดิม = นับครั้งเดียว
    v.end = r.createdAt.toISOString();
    v.last = t;
  }
  done.push(...open.values());
  return done
    .sort((a, b) => b.start.localeCompare(a.start))
    .map(({ start, end, source, sourceType, device, paths }) => ({ start, end, source, sourceType, device, paths }));
}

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
    // ทุกหน้า (ไม่จำกัดจำนวน) · entries = เป็นหน้าแรกที่เข้ามากี่ครั้ง
    prisma.$queryRaw<{ path: string; views: number; visitors: number; entries: number }[]>`
      SELECT path, count(*)::int AS views, count(DISTINCT visitor)::int AS visitors,
             count(*) FILTER (WHERE "isEntry")::int AS entries
      FROM page_views WHERE "createdAt" >= ${from}
      GROUP BY path ORDER BY views DESC, path`,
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
  const [landing, recent] = await Promise.all([
    // มาจากไหน → เข้าหน้าไหนเป็นหน้าแรก
    prisma.$queryRaw<{ source: string; sourceType: SourceType; path: string; visits: number }[]>`
      SELECT source, "sourceType", path, count(*)::int AS visits
      FROM page_views WHERE "createdAt" >= ${from} AND "isEntry"
      GROUP BY 1, 2, 3 ORDER BY visits DESC LIMIT 500`,
    // การเปิดหน้าล่าสุด ใช้ต่อเป็นเส้นทางของการเข้าชมแต่ละครั้ง
    prisma.$queryRaw<VisitRow[]>`
      SELECT visitor, path, "isEntry", source, "sourceType", device, "createdAt"
      FROM page_views WHERE "createdAt" >= ${from}
      ORDER BY "createdAt" DESC LIMIT 3000`,
  ]);

  const landingBy = new Map<string, { path: string; visits: number }[]>();
  for (const l of landing) {
    const k = `${l.sourceType}:${l.source}`;
    const list = landingBy.get(k) ?? [];
    if (list.length < 5) list.push({ path: l.path, visits: l.visits });
    landingBy.set(k, list);
  }

  // รวมตามหมวดของหน้า (หน้าแรก สินค้า บริการ ...)
  const secMap = new Map<string, { section: string; views: number; pages: number }>();
  for (const p of pages) {
    const sec = sectionLabel(p.path);
    const x = secMap.get(sec) ?? { section: sec, views: 0, pages: 0 };
    x.views += p.views;
    x.pages += 1;
    secMap.set(sec, x);
  }
  const sections = [...secMap.values()].sort((a, b) => b.views - a.views);

  // เติมวันที่ไม่มีข้อมูลให้ครบทุกวันในช่วง
  const byDay = new Map(daily.map((d) => [d.day, d]));
  const series = Array.from({ length: days }, (_, i) => {
    const day = new Date(from.getTime() + TZ_OFFSET + i * DAY).toISOString().slice(0, 10);
    const d = byDay.get(day);
    return { day, views: d?.views ?? 0, visitors: d?.visitors ?? 0 };
  });

  return {
    days, cur, prev, series, pages, sections, sources, types, devices, langs, campaigns,
    landing: Object.fromEntries(landingBy), visits: toVisits(recent).slice(0, 30), live: live[0]?.n ?? 0,
  };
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

/** หมวดของหน้า เช่น /th/products/abc → "สินค้า" */
export function sectionLabel(path: string) {
  const section = path.split("/")[2];
  return section ? (SECTION[section] ?? section) : "หน้าแรก";
}

/** รายละเอียดของหน้าเดียว (/ab-admin/stats?path=...) */
export async function getPageReport(days: RangeDays, path: string) {
  const now = Date.now();
  const from = startOfDay(now, days - 1);
  const [tot, daily, sources, devices, flow] = await Promise.all([
    prisma.$queryRaw<{ views: number; visitors: number; entries: number }[]>`
      SELECT count(*)::int AS views, count(DISTINCT visitor)::int AS visitors,
             count(*) FILTER (WHERE "isEntry")::int AS entries
      FROM page_views WHERE "createdAt" >= ${from} AND path = ${path}`,
    prisma.$queryRaw<{ day: string; views: number; visitors: number }[]>`
      SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD') AS day,
             count(*)::int AS views, count(DISTINCT visitor)::int AS visitors
      FROM page_views WHERE "createdAt" >= ${from} AND path = ${path}
      GROUP BY 1 ORDER BY 1`,
    prisma.$queryRaw<{ source: string; sourceType: SourceType; visits: number }[]>`
      SELECT source, "sourceType", count(*)::int AS visits
      FROM page_views WHERE "createdAt" >= ${from} AND path = ${path} AND "isEntry"
      GROUP BY 1, 2 ORDER BY visits DESC LIMIT 15`,
    prisma.$queryRaw<{ device: string; visitors: number }[]>`
      SELECT device, count(DISTINCT visitor)::int AS visitors
      FROM page_views WHERE "createdAt" >= ${from} AND path = ${path}
      GROUP BY 1 ORDER BY visitors DESC`,
    // หน้าก่อนหน้า / หน้าถัดไป ของผู้เข้าชมคนเดียวกัน ("" = เข้ามาที่หน้านี้เลย / ออกจากเว็บ)
    prisma.$queryRaw<{ dir: "prev" | "next"; other: string; n: number }[]>`
      WITH v AS (
        SELECT path, "isEntry",
               lag(path) OVER w AS prev, lead(path) OVER w AS next, lead("isEntry") OVER w AS "nextEntry"
        FROM page_views WHERE "createdAt" >= ${from}
        WINDOW w AS (PARTITION BY visitor ORDER BY "createdAt")
      )
      SELECT 'prev' AS dir, CASE WHEN "isEntry" OR prev IS NULL THEN '' ELSE prev END AS other, count(*)::int AS n
      FROM v WHERE path = ${path} GROUP BY 2
      UNION ALL
      SELECT 'next', CASE WHEN next IS NULL OR "nextEntry" THEN '' ELSE next END, count(*)::int
      FROM v WHERE path = ${path} GROUP BY 2`,
  ]);
  const byDay = new Map(daily.map((d) => [d.day, d]));
  const series = Array.from({ length: days }, (_, i) => {
    const day = new Date(from.getTime() + TZ_OFFSET + i * DAY).toISOString().slice(0, 10);
    const d = byDay.get(day);
    return { day, views: d?.views ?? 0, visitors: d?.visitors ?? 0 };
  });
  const top = (dir: "prev" | "next") =>
    flow.filter((f) => f.dir === dir && f.other !== path).sort((a, b) => b.n - a.n).slice(0, 10);
  return {
    days, path, totals: tot[0] ?? { views: 0, visitors: 0, entries: 0 }, series, sources, devices,
    prev: top("prev"), next: top("next"),
  };
}
export type PageReport = Awaited<ReturnType<typeof getPageReport>>;
