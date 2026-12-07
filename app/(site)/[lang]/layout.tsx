import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LOCALES, isLocale } from "@/lib/i18n";
import { contactInfo, getUi } from "@/lib/site/dictionary";
import { getSitePage } from "@/lib/cms/store";
import { getSiteCompany } from "@/lib/site/cached";
import SiteHeader from "@/components/site/SiteHeader";
import SiteFooter from "@/components/site/SiteFooter";
import PageViewTracker from "@/components/site/PageViewTracker";
import "../site.css";

// หน้าเว็บไซต์ 2 ภาษา: /th/... และ /en/... (เข้า / จะถูกส่งไปภาษาที่เหมาะสมใน proxy.ts)
export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const { company } = await getSiteCompany(lang);
  return {
    title: contactInfo(lang, company).name,
    icons: { icon: "/site/logo-mark.png" },
  };
}

export default async function SiteLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const ui = getUi(lang);
  const [{ company, year }, layout] = await Promise.all([getSiteCompany(lang), getSitePage("layout", lang)]);

  return (
    <html lang={lang} className="scroll-smooth" data-scroll-behavior="smooth">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font -- ฟอนต์เดียวกับต้นแบบ (Outfit + Prompt) */}
        <link
          href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&family=Prompt:wght@300;400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-slate-50 text-slate-800 font-['Outfit',_font-family:system-ui] antialiased selection:bg-[#008080] selection:text-white overflow-x-hidden">
        <SiteHeader locale={lang} nav={layout.nav} brand={layout.brand.short} companyName={contactInfo(lang, company).name} ui={ui} />
        {/* แต่ละหน้าใส่ <SiteMain> เอง (ต้นแบบตั้ง data-outline-headings ต่างกันในแต่ละหน้า) */}
        {children}
        <SiteFooter locale={lang} layout={layout} company={company} year={year} ui={ui} />
        <PageViewTracker />
      </body>
    </html>
  );
}
