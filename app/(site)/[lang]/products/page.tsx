import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n";
import { lines } from "@/lib/cms/fields";
import { getSitePage } from "@/lib/cms/store";
import { href } from "@/lib/site/dictionary";
import { listProducts } from "@/lib/site/products";
import ProductsBrowser from "@/components/site/ProductsBrowser";
import SiteMain from "@/components/site/SiteMain";

// สินค้า: ข้อความแก้ได้ที่หลังบ้าน > เว็บไซต์ > สินค้า (หน้า)
// รายการสินค้าจัดการที่ หลังบ้าน > สินค้า (เฉพาะสินค้าที่ "เปิดขาย" จะแสดงบนเว็บ)
const c = { "data-astro-cid-wvoby4lr": "" };

export async function generateMetadata({ params }: PageProps<"/[lang]/products">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const { seo } = await getSitePage("products", lang);
  return { title: seo.title, description: seo.description, alternates: { languages: { th: "/th/products", en: "/en/products" } } };
}

export default async function ProductsPage({ params }: PageProps<"/[lang]/products">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [t, data] = await Promise.all([getSitePage("products", lang), listProducts(lang)]);

  return (
    <SiteMain>
      <section className="site-cover relative overflow-hidden py-12 sm:py-16 bg-slate-50" {...c}>
        {t.hero.image && (
          // eslint-disable-next-line @next/next/no-img-element -- ภาพพื้นหลังจาง ๆ
          <img src={t.hero.image} alt="" className="absolute inset-0 w-full h-full object-cover opacity-[0.16]" {...c} />
        )}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-4 relative z-10" {...c}>
          <h1 className="products-fade text-3xl sm:text-5xl font-black text-slate-900 leading-tight font-['Prompt']" {...c}>
            {t.hero.title}
          </h1>
          {t.hero.text && (
            <p className="products-fade text-slate-600 text-sm sm:text-base max-w-3xl mx-auto font-['Prompt'] leading-relaxed font-medium" {...c}>
              {lines(t.hero.text).map((line, i) => (
                <span key={i} className="block" {...c}>
                  {line}
                </span>
              ))}
            </p>
          )}
        </div>
      </section>
      {t.hero.notice && (
        <p className="max-w-7xl mx-auto px-6 pt-5 text-sm text-slate-500" {...c}>
          {t.hero.notice}
        </p>
      )}
      <ProductsBrowser
        {...data}
        t={{ filter: t.filter, labels: t.labels, card: t.card, dialog: t.dialog }}
        locale={lang}
        contactHref={href(lang, "contact")}
      />
    </SiteMain>
  );
}
