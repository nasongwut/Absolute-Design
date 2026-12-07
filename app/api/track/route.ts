import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE } from "@/lib/admin-auth";
import { classifySource, deviceOf, isBot } from "@/lib/analytics/source";
import { clientIp, visitorId } from "@/lib/analytics/visitor";

// รับการเปิดหน้าเว็บจาก components/site/PageViewTracker.tsx แล้วบันทึกสถิติ
// ไม่นับ: บอท, ผู้ดูแลที่ล็อกอินอยู่, คำขอจากเว็บอื่น, path ที่ไม่ใช่หน้าเว็บไซต์
// ตอบ 204 เสมอ (ไม่บอกผู้เรียกว่าบันทึกหรือไม่)

const PATH = /^\/(th|en)(\/[^\s?#<>"]*)?$/; // slug ภาษาไทยก็ได้
const KEEP_DAYS = 400; // เก็บข้อมูลย้อนหลังประมาณ 13 เดือน
const LIMIT = 120; // ต่อผู้เข้าชม ต่อ 10 นาที (กันยิงข้อมูลปลอม)
const WINDOW_MS = 10 * 60_000;
const hits = new Map<string, { count: number; reset: number }>();

const done = () => new Response(null, { status: 204 });
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function limited(visitor: string, now: number) {
  if (hits.size > 50_000) hits.clear(); // กันหน่วยความจำโต
  const h = hits.get(visitor);
  if (!h || h.reset < now) {
    hits.set(visitor, { count: 1, reset: now + WINDOW_MS });
    return false;
  }
  return ++h.count > LIMIT;
}

export async function POST(req: Request) {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return done();
  const ua = req.headers.get("user-agent") ?? "";
  if (isBot(ua)) return done();
  if ((await cookies()).get(SESSION_COOKIE)?.value) return done(); // ไม่นับผู้ดูแลระบบ

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return done();
  let path = text(body.path, 300);
  if (path.length > 3 && path.endsWith("/")) path = path.slice(0, -1);
  if (!PATH.test(path)) return done();

  const now = Date.now();
  const visitor = visitorId(clientIp(req.headers), ua, now);
  if (limited(visitor, now)) return done();

  const entry = body.entry === true;
  const utm = new URLSearchParams(entry ? text(body.search, 500) : "");
  const utmSource = utm.get("utm_source")?.slice(0, 60) ?? "";
  const { source, sourceType } = entry
    ? classifySource({ referrer: text(body.referrer, 500), utmSource, ua })
    : { source: "", sourceType: "direct" };

  try {
    await prisma.pageView.create({
      data: {
        path,
        lang: path.slice(1, 3),
        visitor,
        isEntry: entry,
        source: source.slice(0, 120),
        sourceType,
        utmSource,
        utmMedium: utm.get("utm_medium")?.slice(0, 60) ?? "",
        utmCampaign: utm.get("utm_campaign")?.slice(0, 120) ?? "",
        device: deviceOf(ua),
      },
    });
    // ลบข้อมูลเก่าเป็นครั้งคราว (ประมาณ 1 ใน 500 ครั้ง)
    if (Math.random() < 0.002)
      await prisma.pageView.deleteMany({ where: { createdAt: { lt: new Date(now - KEEP_DAYS * 86_400_000) } } });
  } catch {
    // สถิติไม่ควรทำให้หน้าเว็บมีปัญหา
  }
  return done();
}
