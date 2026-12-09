import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@/lib/i18n";
import { contactInfo, href, telHref } from "@/lib/site/dictionary";
import { getSiteCompany } from "@/lib/site/cached";
import SiteMain from "@/components/site/SiteMain";

// นโยบายความเป็นส่วนตัว (พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 — PDPA)
// ชื่อบริษัท ที่อยู่ เบอร์ อีเมล มาจากหลังบ้าน > ตั้งค่าบริษัท
// ระยะเวลาเก็บข้อมูลในหน้านี้ต้องตรงกับงานลบข้อมูลอัตโนมัติบนเซิร์ฟเวอร์ (lib/site/retention.ts: ข้อความติดต่อ 2 ปี เฉพาะสถานะ ใหม่/เสร็จสิ้น/ยกเลิก · IP 90 วัน · สถิติ ~13 เดือน)
const UPDATED = "2026-12-09";

type Section = { title: string; body: string[] };

function content(lang: Locale, company: { name: string; address: string; phone: string; email: string }) {
  if (lang === "en")
    return {
      title: "Privacy Policy",
      intro: `${company.name} ("the Company", "we") respects your privacy. This policy explains what personal data we collect through this website, why, how long we keep it, and your rights under Thailand's Personal Data Protection Act B.E. 2562 (PDPA).`,
      updated: "Last updated",
      contactTitle: "Contact us / Data controller",
      sections: [
        {
          title: "1. Data we collect",
          body: [
            "Contact form: your name, phone number, topic, message, any photos or videos you attach, the language of the page, and the IP address and time of submission.",
            "Website statistics: the pages you open, the website or campaign you came from, and your device type (mobile / tablet / desktop). We do not store your IP address for statistics — we keep only a pseudonymous code derived from your IP address and browser that rotates daily, so visits cannot be linked across days.",
            "Cookies: we only use a language cookie (NEXT_LOCALE) to remember Thai or English. We do not use advertising or tracking cookies. Statistics are not collected if your browser sends Do Not Track or Global Privacy Control.",
          ],
        },
        {
          title: "2. Why we use it (purpose and legal basis)",
          body: [
            "To reply to your enquiry, assess the job, prepare quotations and provide the services you ask for (steps prior to entering into a contract — PDPA section 24(3)).",
            "The IP address is used only to prevent spam and abuse of the form (legitimate interest — section 24(5)).",
            "Pseudonymous statistics help us improve the website (legitimate interest).",
            "We do not sell your data or use it for marketing without your consent.",
          ],
        },
        {
          title: "3. How long we keep it",
          body: [
            "Contact form messages and attachments: 2 years from the date received, then deleted automatically. Enquiries that are still being handled (under review, quoted or work in progress) are kept until the job is closed, and data that becomes part of a contract, quotation or tax document is kept as long as the law requires.",
            "IP address of form submissions: 90 days.",
            "Website statistics (pseudonymous): about 13 months.",
          ],
        },
        {
          title: "4. Who can see it",
          body: [
            "Only our staff who handle enquiries and services, through a password-protected back office. We do not disclose your data to third parties except where required by law.",
            "Service providers that host or protect this website (e.g. the server provider, and Cloudflare if anti-spam verification is enabled) process data on our behalf only. The map on the contact page is provided by Google Maps.",
          ],
        },
        {
          title: "5. Your rights",
          body: [
            "You may request access to or a copy of your data, correction, deletion, restriction or objection to processing, data portability, and withdraw consent where processing is based on consent.",
            "Send your request to the contact details below. We will respond within 30 days. You may also complain to the Office of the Personal Data Protection Committee (PDPC).",
          ],
        },
        {
          title: "6. Security",
          body: [
            "Data is transmitted over HTTPS and stored on servers with access control. Attachments are checked for file type before they are stored.",
          ],
        },
      ] satisfies Section[],
    };
  return {
    title: "นโยบายความเป็นส่วนตัว",
    intro: `${company.name} ("บริษัท" หรือ "เรา") เคารพความเป็นส่วนตัวของคุณ นโยบายนี้อธิบายว่าเราเก็บข้อมูลส่วนบุคคลใดผ่านเว็บไซต์นี้ เพื่ออะไร เก็บนานเท่าใด และสิทธิของคุณตามพระราชบัญญัติคุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 (PDPA)`,
    updated: "ปรับปรุงล่าสุด",
    contactTitle: "ติดต่อเรา / ผู้ควบคุมข้อมูลส่วนบุคคล",
    sections: [
      {
        title: "1. ข้อมูลที่เราเก็บ",
        body: [
          "แบบฟอร์มติดต่อ: ชื่อ เบอร์โทรศัพท์ หัวข้อ ข้อความ รูปภาพหรือวิดีโอที่แนบมา ภาษาของหน้าเว็บ รวมถึงหมายเลข IP และเวลาที่ส่ง",
          "สถิติการเข้าชมเว็บไซต์: หน้าที่เปิด เว็บไซต์หรือแคมเปญที่พามา และชนิดอุปกรณ์ (มือถือ / แท็บเล็ต / คอมพิวเตอร์) โดยไม่เก็บหมายเลข IP — เก็บเพียงรหัสแฝง (pseudonymous) ที่คำนวณจาก IP และเบราว์เซอร์ และเปลี่ยนใหม่ทุกวัน จึงเชื่อมโยงการเข้าชมข้ามวันไม่ได้",
          "คุกกี้: ใช้เฉพาะคุกกี้จำภาษา (NEXT_LOCALE) ไทย/อังกฤษ ไม่ใช้คุกกี้โฆษณาหรือติดตามตัว และไม่เก็บสถิติหากเบราว์เซอร์ของคุณตั้ง Do Not Track หรือ Global Privacy Control",
        ],
      },
      {
        title: "2. วัตถุประสงค์และฐานทางกฎหมาย",
        body: [
          "เพื่อติดต่อกลับ ประเมินงาน จัดทำใบเสนอราคา และให้บริการตามที่คุณสอบถาม (เป็นการดำเนินการตามคำขอก่อนเข้าทำสัญญา — มาตรา 24(3))",
          "หมายเลข IP ใช้เพื่อป้องกันสแปมและการใช้แบบฟอร์มในทางที่ผิดเท่านั้น (ประโยชน์โดยชอบด้วยกฎหมาย — มาตรา 24(5))",
          "สถิติแบบใช้รหัสแฝงใช้ปรับปรุงเว็บไซต์ (ประโยชน์โดยชอบด้วยกฎหมาย)",
          "เราไม่ขายข้อมูลของคุณ และไม่นำไปใช้ทางการตลาดโดยไม่ได้รับความยินยอม",
        ],
      },
      {
        title: "3. ระยะเวลาการเก็บรักษา",
        body: [
          "ข้อความจากแบบฟอร์มติดต่อและไฟล์แนบ: 2 ปีนับจากวันที่ได้รับ แล้วจะถูกลบโดยอัตโนมัติ — ยกเว้นเรื่องที่ยังดำเนินการอยู่ (กำลังพิจารณา เสนอราคาแล้ว หรือกำลังดำเนินงาน) จะเก็บไว้จนกว่าจะปิดงาน และข้อมูลที่กลายเป็นส่วนหนึ่งของสัญญา ใบเสนอราคา หรือเอกสารภาษี จะเก็บตามระยะที่กฎหมายกำหนด",
          "หมายเลข IP ของผู้ส่งแบบฟอร์ม: 90 วัน",
          "สถิติการเข้าชม (รหัสแฝง): ประมาณ 13 เดือน",
        ],
      },
      {
        title: "4. ผู้ที่เข้าถึงข้อมูล",
        body: [
          "เฉพาะพนักงานของบริษัทที่ดูแลงานสอบถามและงานบริการ ผ่านระบบหลังบ้านที่ต้องเข้าสู่ระบบ เราไม่เปิดเผยข้อมูลแก่บุคคลภายนอก เว้นแต่กฎหมายกำหนด",
          "ผู้ให้บริการที่ดูแลหรือป้องกันเว็บไซต์ (เช่น ผู้ให้บริการเซิร์ฟเวอร์ และ Cloudflare หากเปิดใช้ระบบตรวจสอบป้องกันสแปม) ประมวลผลข้อมูลแทนเราเท่านั้น แผนที่ในหน้าติดต่อเราให้บริการโดย Google Maps",
        ],
      },
      {
        title: "5. สิทธิของเจ้าของข้อมูล",
        body: [
          "คุณมีสิทธิขอเข้าถึงหรือขอสำเนาข้อมูล ขอแก้ไข ขอลบ ขอระงับหรือคัดค้านการประมวลผล ขอโอนย้ายข้อมูล และถอนความยินยอม (กรณีที่ประมวลผลโดยอาศัยความยินยอม)",
          "ส่งคำขอได้ตามช่องทางด้านล่าง เราจะตอบกลับภายใน 30 วัน และคุณมีสิทธิร้องเรียนต่อสำนักงานคณะกรรมการคุ้มครองข้อมูลส่วนบุคคล (สคส.)",
        ],
      },
      {
        title: "6. การรักษาความปลอดภัย",
        body: ["ข้อมูลส่งผ่าน HTTPS และจัดเก็บบนเซิร์ฟเวอร์ที่จำกัดสิทธิ์การเข้าถึง ไฟล์แนบจะถูกตรวจชนิดไฟล์ก่อนจัดเก็บ"],
      },
    ] satisfies Section[],
  };
}

export async function generateMetadata({ params }: PageProps<"/[lang]/privacy-policy">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const { company } = await getSiteCompany(lang);
  const t = content(lang, contactInfo(lang, company));
  return {
    title: `${t.title} | ${contactInfo(lang, company).name}`,
    description: t.intro.slice(0, 200),
    alternates: { languages: { th: "/th/privacy-policy", en: "/en/privacy-policy" } },
  };
}

export default async function PrivacyPolicyPage({ params }: PageProps<"/[lang]/privacy-policy">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { company } = await getSiteCompany(lang);
  const info = contactInfo(lang, company);
  const t = content(lang, info);

  return (
    <SiteMain>
      <section className="bg-white py-12 sm:py-16">
        <article className="max-w-3xl mx-auto px-5 sm:px-8 font-['Prompt'] text-slate-700">
          <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 mb-3">{t.title}</h1>
          <p className="text-sm text-slate-500 mb-8">
            {t.updated}: <time dateTime={UPDATED}>{UPDATED}</time>
          </p>
          <p className="leading-relaxed mb-8">{t.intro}</p>
          {t.sections.map((s) => (
            <section key={s.title} className="mb-8">
              <h2 className="text-xl font-bold text-slate-900 mb-3">{s.title}</h2>
              <ul className="list-disc pl-6 space-y-2 leading-relaxed">
                {s.body.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>
          ))}
          <section className="mt-10 rounded-2xl border border-slate-200 bg-slate-50 p-5 sm:p-7">
            <h2 className="text-xl font-bold text-slate-900 mb-3">{t.contactTitle}</h2>
            <p className="font-semibold text-slate-800">{info.name}</p>
            <p className="mt-1">{info.address}</p>
            <p className="mt-3">
              {lang === "th" ? "โทร" : "Phone"}:{" "}
              <a href={telHref(info.phone)} className="text-[#008080] underline underline-offset-2">
                {info.phone}
              </a>
            </p>
            <p className="mt-1">
              {lang === "th" ? "อีเมล" : "Email"}:{" "}
              <a href={`mailto:${info.email}`} className="text-[#008080] underline underline-offset-2">
                {info.email}
              </a>
            </p>
            <p className="mt-4">
              <Link href={href(lang, "contact")} className="text-[#008080] font-semibold hover:underline">
                {lang === "th" ? "ไปหน้าติดต่อเรา →" : "Go to Contact page →"}
              </Link>
            </p>
          </section>
        </article>
      </section>
    </SiteMain>
  );
}
