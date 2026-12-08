import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import type { PageContent } from "@/lib/cms/store";
import { contactInfo, href, type NavKey, type Ui } from "@/lib/site/dictionary";
import type { PublicCompany } from "@/lib/site/queries";
import ContactChannels from "./ContactChannels";

// ส่วนท้ายเว็บไซต์: ข้อความแก้ได้ที่หลังบ้าน > เว็บไซต์ > ส่วนหัวและส่วนท้าย
// ชื่อบริษัท เบอร์ อีเมล ที่อยู่ LINE มาจากหลังบ้าน > ตั้งค่าบริษัท
const linkCls = "text-sm text-white/90 hover:text-[#FFD866] transition-colors duration-200";

export default function SiteFooter({
  locale,
  layout,
  company,
  year,
  ui,
}: {
  locale: Locale;
  layout: PageContent<"layout">;
  company: PublicCompany | null;
  year: number;
  ui: Ui;
}) {
  const c = contactInfo(locale, company);
  const f = layout.footer;
  const quick: NavKey[] = ["about", "services", "products", "portfolio", "news", "contact"];

  return (
    <footer className="brand-footer bg-[#008080] text-white pt-10 pb-8 relative overflow-hidden">
      <div className="absolute bottom-0 right-0 w-96 h-96 bg-[#008080]/10 rounded-full blur-[10rem] -z-10" />
      <div className="absolute top-0 left-0 w-96 h-96 bg-[#FFD866]/5 rounded-full blur-[10rem] -z-10" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 mb-8">
          <div className="md:col-span-5 space-y-5">
            <Link href={href(locale, "home")} className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-white overflow-hidden flex items-center justify-center p-0.5 shadow-md">
                {/* eslint-disable-next-line @next/next/no-img-element -- โลโก้เล็ก ไม่ต้องปรับขนาด */}
                <img src="/site/logo-mark.png" alt={`${c.name} ${ui.logo}`} className="w-full h-full object-contain" />
              </div>
              <span className="min-w-0 text-sm sm:text-base font-extrabold leading-snug text-white font-['Outfit'] tracking-wide">{c.name}</span>
            </Link>
            <div className="text-xs text-white/80 space-y-1 font-['Prompt']">
              {f.hours && <p>{f.hours}</p>}
              {f.appointment && <p className="leading-relaxed">{f.appointment}</p>}
              <p>📍 {c.address}</p>
            </div>
          </div>

          <div className="md:col-span-3 space-y-4 font-['Prompt']">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">{f.quickLinks}</h3>
            <ul className="space-y-2">
              {quick.map((key) => (
                <li key={key}>
                  <Link href={href(locale, key)} className={linkCls}>
                    {layout.nav[key]}
                  </Link>
                </li>
              ))}
              <li className="pt-1">
                <Link href={`/${locale}/privacy-policy`} className={linkCls}>
                  {layout.nav.privacy}
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-4 font-['Prompt']">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">{f.contact}</h3>
            <ContactChannels variant="dark" t={layout.channels} phone={c.phone} email={c.email} lineUrl={c.lineUrl} closeText={ui.qrClose} />
          </div>
        </div>
        <div className="border-t border-white/20 pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/80">
          <p>
            © {year} {c.name} · {f.rights}
          </p>
          <div className="flex gap-4">
            <Link href={href(locale, "products")} className="hover:text-white/90 transition-colors">
              {f.allProducts}
            </Link>
            <Link href={href(locale, "services")} className="hover:text-white/90 transition-colors">
              {f.ourServices}
            </Link>
            {/* ลิงก์เข้าหลังบ้าน (ยังไม่ล็อกอิน → /admin-login) · rel=nofollow ไม่ให้ search engine ตาม */}
            <Link href="/ab-admin" prefetch={false} rel="nofollow" className="hover:text-white/90 transition-colors">
              {f.admin}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
