import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n";
import { lines } from "@/lib/cms/fields";
import { getSitePage } from "@/lib/cms/store";
import { href } from "@/lib/site/dictionary";
import { Lucide } from "@/components/site/icons";
import SiteMain from "@/components/site/SiteMain";

// เกี่ยวกับเรา: ข้อความ/รูปแก้ได้ที่หลังบ้าน > เว็บไซต์ > เกี่ยวกับเรา
const c = { "data-astro-cid-hc5zm7cu": "" };

export async function generateMetadata({ params }: PageProps<"/[lang]/about">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const { seo } = await getSitePage("about", lang);
  return { title: seo.title, description: seo.description, alternates: { languages: { th: "/th/about", en: "/en/about" } } };
}

export default async function AboutPage({ params }: PageProps<"/[lang]/about">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getSitePage("about", lang);

  return (
    <SiteMain>
      <div className="site-cover about-cover-wrap" {...c}>
        {t.opening.image && (
          // eslint-disable-next-line @next/next/no-img-element -- ภาพพื้นหลังเต็มพื้นที่
          <img className="about-cover-image" src={t.opening.image} alt="" {...c} />
        )}
        <section className="about-opening" {...c}>
          <div className="about-container" {...c}>
            <p className="eyebrow" {...c}>{t.opening.eyebrow}</p>
            <h1 {...c}>{t.opening.title}</h1>
            <p className="about-company" {...c}>{t.opening.company}</p>
          </div>
        </section>
        <section className="about-section" {...c}>
          <div className="about-container company-layout" {...c}>
            <div className="company-copy" {...c}>
              <p className="eyebrow" {...c}>{t.company.eyebrow}</p>
              <h2 {...c}>{t.company.title}</h2>
              {lines(t.company.paragraphs).map((p, i) => (
                <p key={i} className="company-intro" {...c}>
                  {p}
                </p>
              ))}
              <Link className="text-link" href={href(lang, "portfolio")} {...c}>
                {t.company.link}
              </Link>
            </div>
          </div>
        </section>
      </div>

      <section className="about-process" {...c}>
        <div className="about-container" {...c}>
          <header {...c}>
            <p className="eyebrow" {...c}>{t.process.eyebrow}</p>
            <h2 {...c}>{t.process.title}</h2>
            <p {...c}>{t.process.text}</p>
          </header>
          <ol className="process-grid" {...c}>
            {t.process.steps.map((step, i) => (
              <li key={i} {...c}>
                <div className="step-heading" {...c}>
                  <span className="step-number" {...c}>{String(i + 1).padStart(2, "0")}</span>
                  <h3 {...c}>{step.title}</h3>
                </div>
                <p {...c}>{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="about-section" {...c}>
        <div className="about-container capabilities-summary" {...c}>
          <div className="one-stop-copy" {...c}>
            <p className="eyebrow" {...c}>{t.oneStop.eyebrow}</p>
            <h2 {...c}>{t.oneStop.title}</h2>
            <p className="one-stop-description" {...c}>{t.oneStop.text}</p>
            <Link className="text-link" href={href(lang, "services")} {...c}>
              {t.oneStop.link}
            </Link>
          </div>
          <div {...c}>
            <ul className="capability-list" {...c}>
              {t.oneStop.items.map((item, i) => (
                <li key={i} {...c}>
                  <span className="capability-number" aria-hidden="true" {...c}>
                    <Lucide name={item.icon} cid="hc5zm7cu" className="capability-icon" hidden={false} />
                  </span>
                  <span {...c}>{item.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="about-contact" {...c}>
        <div className="about-container" {...c}>
          <h2 {...c}>{t.cta.title}</h2>
          <p {...c}>{t.cta.text}</p>
          <Link href={href(lang, "contact")} {...c}>
            {t.cta.button}
          </Link>
        </div>
      </section>
    </SiteMain>
  );
}
