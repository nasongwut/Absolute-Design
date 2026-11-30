// ค่าคงที่ของเว็บไซต์ที่ไม่ได้แก้จากหลังบ้าน (path ของหน้า, ข้อความปุ่มเล็ก ๆ สำหรับโปรแกรมอ่านหน้าจอ)
// ข้อความที่แสดงบนหน้าเว็บทั้งหมดแก้ได้ที่หลังบ้าน > เว็บไซต์ (ดู lib/cms/pages.ts)
import type { Locale } from "@/lib/i18n";

export type NavKey = "home" | "about" | "services" | "products" | "portfolio" | "news" | "contact";

// path ของแต่ละหน้า (ต่อท้าย /th หรือ /en)
export const NAV_PATH: Record<NavKey, string> = {
  home: "",
  about: "/about",
  services: "/services",
  products: "/products",
  portfolio: "/portfolio",
  news: "/news",
  contact: "/contact",
};

export const NAV_ORDER: NavKey[] = ["home", "about", "services", "products", "portfolio", "contact"];

// ลิงก์ภายในเว็บตามภาษา เช่น href("en", "services") → "/en/services"
export const href = (locale: Locale, key: NavKey) => `/${locale}${NAV_PATH[key]}`;

const UI = {
  th: { toggleMenu: "เปิดหรือปิดเมนู", switchTo: "EN", qrClose: "ปิด QR", logo: "โลโก้" },
  en: { toggleMenu: "Toggle menu", switchTo: "TH", qrClose: "Close QR", logo: "logo" },
} satisfies Record<Locale, Record<string, string>>;

export type Ui = (typeof UI)["th"];
export const getUi = (locale: Locale): Ui => UI[locale];

// ข้อมูลติดต่อตั้งต้น (ใช้เมื่อยังไม่ได้กรอกในหลังบ้าน > ตั้งค่าบริษัท)
export const CONTACT_DEFAULTS = {
  name: { th: "บริษัท แอ็บโซลูท ดีไซน์ แอนด์ เซอร์วิส จำกัด", en: "Absolute Design and Service Co., Ltd." },
  phone: "+66 84 359 7900",
  email: "Bannawat@absolutedesign.co.th",
  taxId: "0135564011421",
  lineUrl: "https://line.me/ti/p/hWfAS5Wvfb",
  address: {
    th: "39/710 หมู่ 1 ตำบลรังสิต อำเภอธัญบุรี จังหวัดปทุมธานี 12110",
    en: "39/710 Moo 1, Rangsit, Thanyaburi, Pathum Thani 12110, Thailand",
  } satisfies Record<Locale, string>,
};

// LINE ในหลังบ้านกรอกได้ทั้งลิงก์เต็มหรือ ID (เช่น @shop หรือรหัสจากลิงก์เชิญ)
export function lineUrl(lineId: string | undefined) {
  const v = (lineId ?? "").trim();
  if (!v) return CONTACT_DEFAULTS.lineUrl;
  if (/^https:\/\//.test(v)) return v;
  return v.startsWith("@") ? `https://line.me/R/ti/p/${encodeURIComponent(v)}` : `https://line.me/ti/p/${encodeURIComponent(v)}`;
}

// ข้อมูลติดต่อที่ใช้แสดง: จากหลังบ้านถ้ามี ไม่งั้นใช้ค่าตั้งต้น
export function contactInfo(
  locale: Locale,
  company: { name?: string; phone?: string; email?: string; address?: string; lineId?: string; taxId?: string } | null
) {
  return {
    name: company?.name || CONTACT_DEFAULTS.name[locale],
    phone: company?.phone || CONTACT_DEFAULTS.phone,
    email: company?.email || CONTACT_DEFAULTS.email,
    address: company?.address || CONTACT_DEFAULTS.address[locale],
    taxId: company?.taxId || CONTACT_DEFAULTS.taxId,
    lineUrl: lineUrl(company?.lineId),
  };
}

export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;
