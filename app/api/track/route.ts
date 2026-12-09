import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE } from "@/lib/admin-auth";
import { classifySource, deviceOf, isBot } from "@/lib/analytics/source";
import { visitorId } from "@/lib/analytics/visitor";
import { clientIpFrom } from "@/lib/request-ip";
import { isSameOrigin } from "@/lib/site/same-origin";

// รับการเปิดหน้าเว็บจาก components/site/PageViewTracker.tsx แล้วบันทึกสถิติ
// ไม่นับ: บอท, ผู้ดูแลที่ล็อกอินอยู่, คำขอจากเว็บอื่น, path ที่ไม่ใช่หน้าเว็บไซต์
// ตอบ 204 เสมอ (ไม่บอกผู้เรียกว่าบันทึกหรือไม่)

// /th, /en หรือ /th/<ส่วน>/<ส่วน> — แต่ละส่วนเป็น a–z 0–9 _ - . ~ %xx หรือภาษาไทย (slug ภาษาไทยก็ได้)
const PATH = /^\/(th|en)(\/[\w\-.~%\u0E00-\u0E7F]*)*$/u;
const MAX_PATH = 300;
const KEEP_DAYS = 400; // เก็บข้อมูลย้อนหลังประมาณ 13 เดือน
const LIMIT = 300; // ต่อ IP ต่อ 10 นาที (กันยิงข้อมูลปลอม · เผื่อออฟฟิศที่ใช้ IP เดียวกันหลายเครื่อง)
const WINDOW_MS = 10 * 60_000;
const MAX_KEYS = 20_000; // จำนวน IP สูงสุดที่จำไว้ (เกินแล้วลบตัวที่เก่าสุดออก ไม่ล้างทั้งหมด)
// Map เรียงตามลำดับที่ใส่ → ใช้เป็น LRU: ใช้งานเมื่อไรย้ายไปท้าย, เต็มเมื่อไรลบตัวแรก (เก่าสุด)
const hits = new Map<string, { count: number; reset: number }>();

const done = () => new Response(null, { status: 204 });
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// นับตาม IP เท่านั้น (เปลี่ยน User-Agent ไม่ได้โควตาใหม่) · IP จาก clientIpFrom (ปลอม X-Forwarded-For ไม่ได้)
function limited(ip: string, now: number) {
  const h = hits.get(ip);
  if (h && h.reset >= now) {
    hits.delete(ip); // ย้ายไปท้าย (ใช้ล่าสุด)
    hits.set(ip, h);
    return ++h.count > LIMIT;
  }
  hits.delete(ip);
  hits.set(ip, { count: 1, reset: now + WINDOW_MS });
  while (hits.size > MAX_KEYS) {
    const oldest = hits.keys().next().value;
    if (oldest === undefined) break;
    hits.delete(oldest);
  }
  return false;
}

export async function POST(req: Request) {
  // ต้องมาจากหน้าเว็บของเราเอง: Sec-Fetch-Site = same-origin และ/หรือ Origin = host เดียวกัน (ต้องมีอย่างน้อยหนึ่งอย่าง)
  if (!isSameOrigin(req, { requireSignal: true })) return done();
  const ua = req.headers.get("user-agent") ?? "";
  if (isBot(ua)) return done();
  if ((await cookies()).get(SESSION_COOKIE)?.value) return done(); // ไม่นับผู้ดูแลระบบ

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return done();
  if (typeof body.path !== "string" || body.path.length > MAX_PATH) return done();
  let path = body.path.trim();
  if (path.length > 3 && path.endsWith("/")) path = path.slice(0, -1);
  if (!PATH.test(path)) return done();

  const now = Date.now();
  const ip = clientIpFrom(req.headers);
  if (limited(ip || "unknown", now)) return done();
  const visitor = visitorId(ip, ua, now);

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
