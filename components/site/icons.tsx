// ไอคอน Lucide ชุดเดียวกับต้นแบบ (คงคลาสและ attribute เดิมไว้ให้ CSS ต้นแบบจับได้)
import type { ReactNode } from "react";

const P: Record<string, ReactNode> = {
  funnel: <path d="M10 20a1 1 0 0 0 .553.895l2 1A1 1 0 0 0 14 21v-7a2 2 0 0 1 .517-1.341L21.74 4.67A1 1 0 0 0 21 3H3a1 1 0 0 0-.742 1.67l7.225 7.989A2 2 0 0 1 10 14z" />,
  "refresh-cw": (
    <>
      <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
      <path d="M8 16H3v5" />
    </>
  ),
  "grid-3x3": (
    <>
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <path d="M3 9h18" />
      <path d="M3 15h18" />
      <path d="M9 3v18" />
      <path d="M15 3v18" />
    </>
  ),
  x: (
    <>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </>
  ),
  wrench: <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.106-3.105c.32-.322.863-.22.983.218a6 6 0 0 1-8.259 7.057l-7.91 7.91a1 1 0 0 1-2.999-3l7.91-7.91a6 6 0 0 1 7.057-8.259c.438.12.54.662.219.984z" />,
  settings: (
    <>
      <path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  cpu: (
    <>
      <path d="M12 20v2" />
      <path d="M12 2v2" />
      <path d="M17 20v2" />
      <path d="M17 2v2" />
      <path d="M2 12h2" />
      <path d="M2 17h2" />
      <path d="M2 7h2" />
      <path d="M20 12h2" />
      <path d="M20 17h2" />
      <path d="M20 7h2" />
      <path d="M7 20v2" />
      <path d="M7 2v2" />
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <rect x="8" y="8" width="8" height="8" rx="1" />
    </>
  ),
  package: (
    <>
      <path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z" />
      <path d="M12 22V12" />
      <polyline points="3.29 7 12 12 20.71 7" />
      <path d="m7.5 4.27 9 5.15" />
    </>
  ),
  zap: <path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z" />,
  gauge: (
    <>
      <path d="m12 14 4-4" />
      <path d="M3.34 19a10 10 0 1 1 17.32 0" />
    </>
  ),
  phone: <path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384" />,
  mail: (
    <>
      <path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7" />
      <rect x="2" y="4" width="20" height="16" rx="2" />
    </>
  ),
  "arrow-up-right": (
    <>
      <path d="M7 7h10v10" />
      <path d="M7 17 17 7" />
    </>
  ),
  user: (
    <>
      <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </>
  ),
  "file-text": (
    <>
      <path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z" />
      <path d="M14 2v5a1 1 0 0 0 1 1h5" />
      <path d="M10 9H8" />
      <path d="M16 13H8" />
      <path d="M16 17H8" />
    </>
  ),
  "map-pin": (
    <>
      <path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" />
      <circle cx="12" cy="10" r="3" />
    </>
  ),
  clock: (
    <>
      <path d="M12 6v6l4 2" />
      <circle cx="12" cy="12" r="10" />
    </>
  ),
  send: (
    <>
      <path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z" />
      <path d="m21.854 2.147-10.94 10.939" />
    </>
  ),
};

export type LucideName = keyof typeof P;
export type IconName = "wrench" | "settings" | "cpu" | "package" | "zap" | "gauge";

// cid = data-astro-cid ของหน้านั้น (CSS ต้นแบบบางส่วนจับ attribute นี้)
export function Lucide({ name, className = "", cid, hidden = true }: { name: string; className?: string; cid?: string; hidden?: boolean }) {
  const extra = cid ? { [`data-astro-cid-${cid}`]: "true" } : {};
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      strokeWidth={2}
      width={24}
      height={24}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
      viewBox="0 0 24 24"
      aria-hidden={hidden || undefined}
      {...extra}
      className={`lucide lucide-${name}${className ? " " + className : ""}`}
    >
      {P[name] ?? P.settings}
    </svg>
  );
}

export const ServiceIcon = ({ name }: { name: IconName }) => <Lucide name={name} cid="67wp7oc7" />;
export const PhoneIcon = () => <Lucide name="phone" cid="dkh6vlrr" className="h-5 w-5" />;
export const MailIcon = () => <Lucide name="mail" cid="dkh6vlrr" className="h-5 w-5" />;
export const ArrowUpRightIcon = () => <Lucide name="arrow-up-right" cid="dkh6vlrr" className="h-4 w-4 shrink-0 text-[#FFD866]" />;

const cid = { "data-astro-cid-dkh6vlrr": "" };

export function LineIcon() {
  return (
    <svg viewBox="0 0 32 32" fill="currentColor" {...cid}>
      <path d="M28 14c0 6-8 11-14 14l1-6C8 22 3 19 3 14S8 4 16 4s12 4 12 10Z" {...cid} />
      <text x="16" y="16" textAnchor="middle" fill="#008080" fontFamily="Arial,sans-serif" fontSize="7" fontWeight="700" {...cid}>
        LINE
      </text>
    </svg>
  );
}

export function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 32 32" fill="none" {...cid}>
      <path d="M27 15a11 11 0 0 1-16 10l-7 2 2-7A11 11 0 1 1 27 15Z" stroke="currentColor" strokeWidth="2" {...cid} />
      <path d="M12 9c-4 2 0 10 5 13 3 1 5-1 5-3l-4-2-2 2c-2-1-4-3-5-5l2-1-1-4Z" fill="currentColor" {...cid} />
    </svg>
  );
}

export function WeChatIcon() {
  return (
    <svg viewBox="0 0 32 32" fill="currentColor" {...cid}>
      <path d="M19 5C8-1-2 11 7 18l-1 4 5-2c2 1 4 1 6 0-5-4-3-11 3-13L19 5Z" {...cid} />
      <path d="M21 9c-9 0-12 11-4 14 2 1 4 1 6 0l5 2-1-4c7-6 2-12-6-12Z" {...cid} />
      <circle cx="10" cy="9" r="1.3" fill="#008080" {...cid} />
      <circle cx="16" cy="9" r="1.3" fill="#008080" {...cid} />
      <circle cx="19" cy="14" r="1.2" fill="#008080" {...cid} />
      <circle cx="25" cy="14" r="1.2" fill="#008080" {...cid} />
    </svg>
  );
}
