import { ArrowUpRightIcon, LineIcon, Lucide, WeChatIcon, WhatsAppIcon } from "./icons";
import QrChannel from "./QrChannel";
import { telHref } from "@/lib/site/dictionary";

// ปุ่มโทร/อีเมล + LINE/WhatsApp/WeChat ใช้ทั้งส่วนท้าย (สีเข้ม) และหน้าติดต่อเรา (สีอ่อน)
export type ChannelTexts = {
  phone: string;
  email: string;
  lineText: string;
  qrText: string;
  qrAdd: string;
  qrSave: string;
  qrWhatsapp: string;
  qrWechat: string;
  qrName: string;
};

const cid = { "data-astro-cid-dkh6vlrr": "" };

export default function ContactChannels({
  variant,
  t,
  phone,
  email,
  lineUrl,
  closeText,
}: {
  variant: "dark" | "light";
  t: ChannelTexts;
  phone: string;
  email: string;
  lineUrl: string;
  closeText: string;
}) {
  const dark = variant === "dark";
  const card = `flex min-h-16 items-center gap-3 rounded-xl border p-4 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#008080] ${
    dark
      ? "border-slate-700 bg-slate-800/60 text-white hover:border-[#008080] hover:bg-slate-800"
      : "border-[#008080]/20 bg-[#008080]/5 text-slate-900 hover:border-[#008080]/50 hover:bg-[#008080]/10"
  }`;
  const sub = `mt-1 block text-xs leading-relaxed [overflow-wrap:anywhere] ${dark ? "text-slate-400" : "text-slate-600"}`;
  const arrow = dark ? <ArrowUpRightIcon /> : <Lucide name="arrow-up-right" cid="dkh6vlrr" className="h-4 w-4 shrink-0 text-[#008080]" />;
  const items = [
    { href: telHref(phone), label: t.phone, value: phone, icon: "phone" },
    { href: `mailto:${email}`, label: t.email, value: email, icon: "mail" },
  ];
  return (
    <>
      <div className={`contact-channel-links space-y-3 font-['Prompt']${dark ? " channels-compact" : ""}`} {...cid}>
        {items.map((x) => (
          <a key={x.icon} href={x.href} aria-label={`${x.label}: ${x.value}`} className={card} {...cid}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#008080] text-white" {...cid}>
              <Lucide name={x.icon} cid="dkh6vlrr" className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1" {...cid}>
              <span className="block text-sm font-semibold" {...cid}>
                {x.label}
              </span>
              <span className={sub} {...cid}>
                {x.value}
              </span>
            </span>
            {arrow}
          </a>
        ))}
      </div>
      <div className={`qr-channels${dark ? " qr-dark qr-compact" : ""}`} {...cid}>
        <a className="qr-open line-social" href={lineUrl} target="_blank" rel="noopener noreferrer" aria-label={`LINE — ${t.lineText}`} {...cid}>
          <span className="qr-icon" aria-hidden="true" {...cid}>
            <LineIcon />
          </span>
          <span {...cid}>
            <strong {...cid}>LINE</strong>
            <small {...cid}>{t.lineText}</small>
          </span>
          <span aria-hidden="true" {...cid}>
            ↗
          </span>
        </a>
        {[
          { name: "WhatsApp", icon: <WhatsAppIcon />, image: t.qrWhatsapp },
          { name: "WeChat", icon: <WeChatIcon />, image: t.qrWechat },
        ]
          .filter((q) => q.image)
          .map((q) => (
            <QrChannel
              key={q.name}
              name={q.name}
              icon={q.icon}
              subtitle={t.qrText}
              addText={t.qrAdd}
              saveText={t.qrSave}
              closeText={closeText}
              image={q.image}
              alt={`${q.name} QR — ${t.qrName}`}
            />
          ))}
      </div>
    </>
  );
}
