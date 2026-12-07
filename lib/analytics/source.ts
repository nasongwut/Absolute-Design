// แยกที่มาของผู้เข้าชม (มาจากเว็บไหน) อุปกรณ์ และบอท — ใช้ทั้งฝั่งบันทึกและฝั่งรายงาน

export const SOURCE_TYPES = ["search", "social", "ai", "referral", "campaign", "direct"] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export const SOURCE_TYPE_LABEL: Record<SourceType, string> = {
  search: "เครื่องมือค้นหา",
  social: "โซเชียลมีเดีย",
  ai: "แชต AI",
  referral: "เว็บอื่นที่ลิงก์มา",
  campaign: "แคมเปญ (UTM)",
  direct: "เข้าตรง / ไม่ทราบที่มา",
};

export const DEVICE_LABEL: Record<string, string> = { mobile: "มือถือ", tablet: "แท็บเล็ต", desktop: "คอมพิวเตอร์" };

// ลำดับสำคัญ: ตัวที่เจาะจงกว่าต้องอยู่ก่อน (เช่น gemini.google.com ก่อน google.*)
const KNOWN: [RegExp, string, SourceType][] = [
  [/^(gemini|bard)\.google\.com$/, "Gemini", "ai"],
  [/^(chatgpt\.com|chat\.openai\.com)$/, "ChatGPT", "ai"],
  [/(^|\.)perplexity\.ai$/, "Perplexity", "ai"],
  [/^copilot\.microsoft\.com$/, "Copilot", "ai"],
  [/^claude\.ai$/, "Claude", "ai"],
  [/(^|\.)google(\.[a-z]{2,3}){1,2}$/, "Google", "search"],
  [/(^|\.)bing\.com$/, "Bing", "search"],
  [/(^|\.)yahoo(\.[a-z]{2,3}){1,2}$/, "Yahoo", "search"],
  [/(^|\.)duckduckgo\.com$/, "DuckDuckGo", "search"],
  [/(^|\.)baidu\.com$/, "Baidu", "search"],
  [/(^|\.)yandex\.[a-z.]+$/, "Yandex", "search"],
  [/(^|\.)naver\.com$/, "Naver", "search"],
  [/(^|\.)ecosia\.org$/, "Ecosia", "search"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/, "Facebook", "social"],
  [/(^|\.)instagram\.com$/, "Instagram", "social"],
  [/(^|\.)(line\.me|lin\.ee)$/, "LINE", "social"],
  [/(^|\.)(x\.com|twitter\.com|t\.co)$/, "X (Twitter)", "social"],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, "LinkedIn", "social"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "YouTube", "social"],
  [/(^|\.)tiktok\.com$/, "TikTok", "social"],
  [/(^|\.)pinterest(\.[a-z]{2,3}){1,2}$/, "Pinterest", "social"],
  [/(^|\.)reddit\.com$/, "Reddit", "social"],
  [/(^|\.)pantip\.com$/, "Pantip", "social"],
  [/(^|\.)(wechat\.com|weixin\.qq\.com)$/, "WeChat", "social"],
  [/(^|\.)whatsapp\.(com|net)$/, "WhatsApp", "social"],
];

// แอปที่เปิดลิงก์ในเบราว์เซอร์ของตัวเองและมักไม่ส่ง referrer
const IN_APP: [RegExp, string][] = [
  [/FBAN|FBAV|FB_IAB|FBIOS/, "Facebook"],
  [/Instagram/, "Instagram"],
  [/\bLine\//, "LINE"],
  [/musical_ly|BytedanceWebview|TikTok/i, "TikTok"],
  [/MicroMessenger/, "WeChat"],
];

/** โดเมนแบบย่อ: ตัด www. / m. / l. / lm. ข้างหน้า */
export function cleanHost(host: string) {
  return host.toLowerCase().replace(/^(www\d?|m|l|lm|mobile)\./, "");
}

function byHost(host: string): { source: string; sourceType: SourceType } {
  const h = cleanHost(host);
  for (const [re, name, type] of KNOWN) if (re.test(h)) return { source: name, sourceType: type };
  return { source: h, sourceType: "referral" };
}

/**
 * ที่มาของการเข้าชม
 * - มี utm_source → แคมเปญ (ชื่อที่รู้จักจะแปลงเป็นชื่อเดียวกัน เช่น facebook → Facebook)
 * - มี referrer จากเว็บอื่น → แยกตามโดเมน
 * - ไม่มี referrer แต่เปิดจากแอป (LINE, Facebook ...) → แอปนั้น
 * - นอกนั้น → เข้าตรง
 */
export function classifySource(input: { referrer?: string; utmSource?: string; ua?: string }): {
  source: string;
  sourceType: SourceType;
} {
  const utm = (input.utmSource ?? "").trim().toLowerCase().slice(0, 60);
  if (utm) {
    const plain = utm.replace(/[^a-z0-9]/g, "");
    const known = KNOWN.find(
      ([re, name]) => re.test(utm) || re.test(`${utm}.com`) || name.toLowerCase().replace(/[^a-z0-9]/g, "") === plain
    );
    return { source: known ? known[1] : utm, sourceType: "campaign" };
  }
  if (input.referrer) {
    try {
      const u = new URL(input.referrer);
      if (u.protocol === "http:" || u.protocol === "https:") return byHost(u.hostname);
      if (u.protocol === "android-app:") return byHost(u.hostname); // เช่น android-app://com.google.android.gm
    } catch {
      // referrer ผิดรูปแบบ — ถือว่าไม่ทราบ
    }
  }
  const ua = input.ua ?? "";
  for (const [re, name] of IN_APP) if (re.test(ua)) return { source: name, sourceType: "social" };
  return { source: "", sourceType: "direct" };
}

export function deviceOf(ua: string): "mobile" | "tablet" | "desktop" {
  if (/iPad|Tablet|PlayBook|Silk|Kindle|Android(?!.*Mobile)/i.test(ua)) return "tablet";
  if (/Mobi|iPhone|iPod|Android|Windows Phone/i.test(ua)) return "mobile";
  return "desktop";
}

const BOT =
  /bot\b|bot\/|crawl|spider|slurp|mediapartners|headless|lighthouse|pagespeed|preview|facebookexternalhit|embedly|whatsapp\/|telegrambot|discordbot|python|curl|wget|httpclient|axios|node-fetch|go-http|java\/|okhttp|monitor|uptime|pingdom/i;

export const isBot = (ua: string) => !ua || BOT.test(ua);
