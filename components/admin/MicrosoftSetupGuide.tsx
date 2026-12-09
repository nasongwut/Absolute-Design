"use client";

import { useRef, useState, type ReactNode } from "react";

// ปุ่ม "วิธีหาค่าที่ต้องกรอก" + หน้าต่างคู่มือทีละขั้น (มีภาพประกอบ) สำหรับหน้า /ab-admin/settings/microsoft
// ภาพเป็นแผนผังจำลองหน้าจอ Microsoft Entra / SharePoint (วาดเป็น SVG) ไม่ใช่ภาพหน้าจอจริง
// ปุ่ม "ไปกรอกช่องนี้" ปิดหน้าต่างแล้วโฟกัสช่องในฟอร์ม MicrosoftSettings ตาม id (ms-tenant, ms-client, ...)

const HL = "#f08c00"; // สีไฮไลต์จุดที่ต้องดู
const INK = "#10292b";
const MUTED = "#6b8183";
const LINE = "#d4e3e3";

/* ---------- ชิ้นส่วนภาพประกอบ ---------- */

function Badge({ x, y: rawY, n }: { x: number; y: number; n: number | string }) {
  const y = Math.max(rawY, 11); // ไม่ให้วงกลมล้นขอบบนของภาพ
  return (
    <g>
      <circle cx={x} cy={y} r={11} fill={HL} />
      <text x={x} y={y + 4} textAnchor="middle" fontSize={12} fontWeight={700} fill="#fff">
        {n}
      </text>
    </g>
  );
}

function Mark({ x, y, w, h, n, side = "left" }: { x: number; y: number; w: number; h: number; n?: number | string; side?: "left" | "right" }) {
  return (
    <g>
      <rect x={x - 3} y={y - 3} width={w + 6} height={h + 6} rx={6} fill="none" stroke={HL} strokeWidth={2.5} />
      {n !== undefined && <Badge x={side === "left" ? x - 3 : x + w + 3} y={y - 3} n={n} />}
    </g>
  );
}

function Btn({ x, y, w, label, primary }: { x: number; y: number; w: number; label: string; primary?: boolean }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={24} rx={4} fill={primary ? "#0f6cbd" : "#fff"} stroke={primary ? "#0f6cbd" : "#c7d3d4"} />
      <text x={x + w / 2} y={y + 16} textAnchor="middle" fontSize={11} fill={primary ? "#fff" : INK}>
        {label}
      </text>
    </g>
  );
}

function T({ x, y, children, size = 11, bold, color = INK, mono }: { x: number; y: number; children: ReactNode; size?: number; bold?: boolean; color?: string; mono?: boolean }) {
  return (
    <text x={x} y={y} fontSize={size} fontWeight={bold ? 600 : 400} fill={color} fontFamily={mono ? "ui-monospace, SFMono-Regular, Menlo, monospace" : undefined}>
      {children}
    </text>
  );
}

/** กรอบเบราว์เซอร์ + หัวพอร์ทัล + เมนูด้านซ้าย */
function Portal({
  url,
  title = "Microsoft Entra admin center",
  nav,
  active,
  children,
  label,
  activeN,
}: {
  url: string;
  title?: string;
  nav?: string[];
  active?: number;
  children: ReactNode;
  label: string;
  activeN?: number;
}) {
  const left = nav ? 168 : 12;
  return (
    <svg viewBox="0 0 640 360" role="img" aria-label={label} className="h-auto w-full rounded-lg border border-[#d4e3e3] bg-white">
      {/* แถบเบราว์เซอร์ */}
      <rect x={0} y={0} width={640} height={30} fill="#eef3f3" />
      {["#f26b5b", "#f5bf4f", "#5fc454"].map((c, i) => (
        <circle key={c} cx={14 + i * 14} cy={15} r={4.5} fill={c} />
      ))}
      <rect x={64} y={7} width={420} height={16} rx={8} fill="#fff" stroke={LINE} />
      <T x={76} y={19} size={10} color={MUTED}>
        🔒 {url}
      </T>
      {/* หัวพอร์ทัล */}
      <rect x={0} y={30} width={640} height={30} fill="#1f2d3d" />
      <T x={14} y={49} size={12} bold color="#fff">
        {title}
      </T>
      {/* เมนูซ้าย */}
      {nav && (
        <g>
          <rect x={0} y={60} width={156} height={300} fill="#f6f8f8" />
          <line x1={156} y1={60} x2={156} y2={360} stroke={LINE} />
          {nav.map((item, i) => {
            const y = 82 + i * 26;
            const on = i === active;
            const sub = item.startsWith("  ");
            return (
              <g key={item + i}>
                {on && <rect x={6} y={y - 15} width={144} height={22} rx={4} fill="#e3eff7" />}
                <T x={sub ? 30 : 16} y={y} size={11} bold={on} color={on ? "#0f6cbd" : INK}>
                  {item.trim()}
                </T>
                {on && <Mark x={6} y={y - 15} w={144} h={22} n={activeN} side="right" />}
              </g>
            );
          })}
        </g>
      )}
      <g transform={`translate(${left} 60)`}>{children}</g>
    </svg>
  );
}

const ENTRA_NAV = ["Home", "Entra ID", "  Overview", "  Users", "  Groups", "  App registrations", "  Enterprise apps", "Identity Governance"];
const APP_NAV = ["Overview", "Quickstart", "Branding & properties", "Authentication", "Certificates & secrets", "Token configuration", "API permissions", "Expose an API"];

function ArtOpenEntra() {
  return (
    <Portal url="entra.microsoft.com" nav={ENTRA_NAV} active={5} activeN={1} label="เมนู Entra ID › App registrations">
      <T x={16} y={30} size={16} bold>
        App registrations
      </T>
      <g>
        <rect x={12} y={44} width={124} height={26} rx={4} fill="#fff" />
        <T x={18} y={61} size={11} color="#0f6cbd">
          ＋ New registration
        </T>
        <Mark x={12} y={44} w={124} h={26} n={2} side="right" />
      </g>
      <T x={152} y={61} size={11} color={MUTED}>
        Endpoints · Troubleshooting
      </T>
      <line x1={12} y1={86} x2={456} y2={86} stroke={LINE} />
      <T x={16} y={106} size={10} bold color={MUTED}>
        Display name
      </T>
      <T x={230} y={106} size={10} bold color={MUTED}>
        Application (client) ID
      </T>
      {["Contoso Mail Sync", "HR Portal"].map((n, i) => (
        <g key={n}>
          <T x={16} y={132 + i * 26}>{n}</T>
          <T x={230} y={132 + i * 26} color={MUTED} mono size={10}>
            {i ? "5a1f…" : "9c2e…"}
          </T>
        </g>
      ))}
    </Portal>
  );
}

function ArtRegister() {
  return (
    <Portal url="entra.microsoft.com › App registrations › Register an application" label="ฟอร์ม Register an application">
      <T x={16} y={30} size={16} bold>
        Register an application
      </T>
      <T x={16} y={62} bold>
        * Name
      </T>
      <rect x={16} y={70} width={360} height={26} rx={4} fill="#fff" stroke="#c7d3d4" />
      <T x={24} y={87}>Absolute Website</T>
      <Mark x={16} y={70} w={360} h={26} n={1} side="right" />

      <T x={16} y={126} bold>
        Supported account types
      </T>
      <circle cx={24} cy={146} r={6} fill="#fff" stroke="#0f6cbd" strokeWidth={2} />
      <circle cx={24} cy={146} r={3} fill="#0f6cbd" />
      <T x={36} y={150}>Accounts in this organizational directory only (Single tenant)</T>
      <Mark x={14} y={136} w={386} h={20} n={2} side="right" />
      {["Accounts in any organizational directory (Multitenant)", "…and personal Microsoft accounts"].map((s, i) => (
        <g key={s}>
          <circle cx={24} cy={172 + i * 22} r={6} fill="#fff" stroke="#9aa9aa" />
          <T x={36} y={176 + i * 22} color={MUTED}>
            {s}
          </T>
        </g>
      ))}
      <T x={16} y={236} bold>
        Redirect URI (optional)
      </T>
      <T x={16} y={254} color={MUTED} size={10}>
        เว้นว่างได้ — ไม่ต้องใช้
      </T>
      <Btn x={16} y={268} w={84} label="Register" primary />
      <Mark x={16} y={268} w={84} h={24} n={3} side="right" />
    </Portal>
  );
}

function ArtOverview() {
  const rows: [string, string, number | null][] = [
    ["Display name", "Absolute Website", null],
    ["Application (client) ID", "1b7c4f2e-8a3d-4c51-9e6a-2f0d3b7a9c11", 1],
    ["Object ID", "d04e…  (ไม่ใช้)", null],
    ["Directory (tenant) ID", "72f988bf-86f1-41af-91ab-2d7cd011db47", 2],
    ["Supported account types", "My organization only", null],
  ];
  return (
    <Portal url="entra.microsoft.com › App registrations › Absolute Website" nav={APP_NAV} active={0} label="หน้า Overview ของแอป">
      <T x={16} y={30} size={16} bold>
        Absolute Website
      </T>
      <T x={16} y={58} bold color={MUTED} size={10}>
        Essentials
      </T>
      {rows.map(([k, v, n], i) => {
        const y = 84 + i * 30;
        return (
          <g key={k}>
            <T x={16} y={y} color={MUTED}>
              {k}
            </T>
            <T x={170} y={y} mono size={10} color={n ? INK : MUTED}>
              {v}
            </T>
            {n && (
              <>
                <T x={420} y={y} size={11} color="#0f6cbd">
                  ⧉
                </T>
                <Mark x={164} y={y - 14} w={270} h={20} n={n} side="right" />
              </>
            )}
          </g>
        );
      })}
      <T x={16} y={250} size={10} color={MUTED}>
        ชี้ที่ค่าแล้วกดไอคอน ⧉ เพื่อคัดลอก
      </T>
    </Portal>
  );
}

function ArtPermissions() {
  return (
    <Portal url="entra.microsoft.com › Absolute Website › API permissions" nav={APP_NAV} active={6} label="หน้า API permissions">
      <T x={16} y={30} size={16} bold>
        API permissions
      </T>
      <Btn x={16} y={46} w={130} label="＋ Add a permission" />
      <Mark x={16} y={46} w={130} h={24} n={1} side="right" />
      <Btn x={176} y={46} w={200} label="✓ Grant admin consent for Contoso" />
      <Mark x={176} y={46} w={200} h={24} n={4} side="right" />
      {/* แผงเลือกสิทธิ์ */}
      <rect x={16} y={88} width={220} height={196} rx={6} fill="#fbfcfc" stroke={LINE} />
      <T x={26} y={108} bold size={10}>
        Request API permissions
      </T>
      <T x={26} y={130}>Microsoft Graph</T>
      <Mark x={24} y={118} w={100} h={16} n={2} side="left" />
      <rect x={26} y={142} width={96} height={30} rx={4} fill="#fff" stroke="#c7d3d4" />
      <T x={32} y={155} size={9} color={MUTED}>
        Delegated
      </T>
      <rect x={128} y={142} width={98} height={30} rx={4} fill="#e3eff7" stroke="#0f6cbd" />
      <T x={134} y={155} size={9} bold color="#0f6cbd">
        Application
      </T>
      <T x={134} y={166} size={8} color={MUTED}>
        permissions
      </T>
      <Mark x={128} y={142} w={98} h={30} n={3} side="right" />
      <rect x={26} y={184} width={200} height={20} rx={3} fill="#fff" stroke="#c7d3d4" />
      <T x={32} y={198} size={10} color={MUTED}>
        🔍 Sites
      </T>
      <rect x={30} y={213} width={10} height={10} rx={2} fill="#0f6cbd" />
      <T x={46} y={222} bold size={10}>
        Sites.Selected
      </T>
      <T x={130} y={222} size={9} color={MUTED}>
        (แนะนำ)
      </T>
      <rect x={30} y={233} width={10} height={10} rx={2} fill="#fff" stroke="#9aa9aa" />
      <T x={46} y={242} size={10} color={MUTED}>
        Sites.ReadWrite.All
      </T>
      <T x={150} y={242} size={9} color="#b3261e">
        (ไม่แนะนำ)
      </T>
      <Btn x={26} y={254} w={110} label="Add permissions" primary />
      {/* ตารางผล */}
      <T x={256} y={108} bold size={10} color={MUTED}>
        API / Permission
      </T>
      <T x={356} y={108} bold size={10} color={MUTED}>
        Status
      </T>
      <line x1={252} y1={116} x2={466} y2={116} stroke={LINE} />
      <T x={256} y={136} size={10}>
        Sites.Selected
      </T>
      <T x={356} y={136} size={10} color="#1b6e3c">
        ✔ Granted
      </T>
      <T x={256} y={160} size={10} color={MUTED}>
        Type: Application
      </T>
      <T x={256} y={196} size={10} color={MUTED}>
        ต้องเห็น “Granted” สีเขียว
      </T>
      <T x={256} y={210} size={10} color={MUTED}>
        จึงจะใช้งานได้
      </T>
    </Portal>
  );
}

function ArtSitesSelected() {
  return (
    <Portal url="developer.microsoft.com/graph/graph-explorer" title="Graph Explorer" label="Graph Explorer สำหรับให้สิทธิ์แอปกับไซต์">
      <rect x={4} y={14} width={56} height={22} rx={4} fill="#0f6cbd" />
      <T x={14} y={29} size={11} bold color="#fff">
        POST
      </T>
      <Mark x={4} y={14} w={56} h={22} n={1} side="left" />
      <rect x={66} y={14} width={400} height={22} rx={4} fill="#fff" stroke="#c7d3d4" />
      <T x={72} y={29} size={9.5} mono>
        https://graph.microsoft.com/v1.0/sites/{"{site-id}"}/permissions
      </T>
      <Btn x={476} y={13} w={80} label="Run query" primary />
      <T x={4} y={62} bold size={10} color={MUTED}>
        Request body
      </T>
      <rect x={4} y={70} width={380} height={150} rx={4} fill="#f6f8f8" stroke={LINE} />
      {[
        "{",
        '  "roles": ["write"],',
        '  "grantedToIdentities": [{',
        '    "application": {',
        '      "id": "<Application (client) ID>",',
        '      "displayName": "Absolute Website"',
        "    }",
        "  }]",
        "}",
      ].map((l, i) => (
        <text key={i} x={14} y={90 + i * 15} fontSize={10} fill={INK} xmlSpace="preserve" style={{ whiteSpace: "pre" }} fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">
          {l}
        </text>
      ))}
      <Mark x={4} y={70} w={380} h={150} n={2} side="right" />
      <rect x={400} y={70} width={210} height={70} rx={4} fill="#fff" stroke={LINE} />
      <T x={410} y={90} size={10} bold>
        Modify permissions
      </T>
      <T x={410} y={108} size={10}>
        Sites.FullControl.All
      </T>
      <Btn x={410} y={112} w={70} label="Consent" />
      <Mark x={400} y={70} w={210} h={70} n={0} side="right" />
      <T x={404} y={170} size={10} color="#1b6e3c">
        ✔ Created – 201
      </T>
      <Mark x={400} y={156} w={110} h={20} n={3} side="right" />
    </Portal>
  );
}

function ArtSecret() {
  return (
    <Portal url="entra.microsoft.com › Absolute Website › Certificates & secrets" nav={APP_NAV} active={4} label="หน้า Certificates & secrets">
      <T x={16} y={30} size={16} bold>
        Certificates &amp; secrets
      </T>
      <T x={16} y={56} size={11} color="#0f6cbd" bold>
        Client secrets (1)
      </T>
      <line x1={16} y1={62} x2={120} y2={62} stroke="#0f6cbd" strokeWidth={2} />
      <Btn x={16} y={74} w={140} label="＋ New client secret" />
      <Mark x={16} y={74} w={140} h={24} n={1} side="right" />
      {/* แผงเพิ่ม secret */}
      <rect x={250} y={70} width={212} height={86} rx={6} fill="#fbfcfc" stroke={LINE} />
      <T x={260} y={90} size={10}>
        Description: website
      </T>
      <T x={260} y={110} size={10}>
        Expires: 730 days (24 months)
      </T>
      <Mark x={256} y={98} w={190} h={16} n={2} side="right" />
      <Btn x={260} y={122} w={60} label="Add" primary />
      {/* ตาราง */}
      {[
        ["Description", 16],
        ["Expires", 96],
        ["Value", 176],
        ["Secret ID", 330],
      ].map(([k, x]) => (
        <T key={k as string} x={x as number} y={186} size={10} bold color={MUTED}>
          {k}
        </T>
      ))}
      <line x1={12} y1={194} x2={462} y2={194} stroke={LINE} />
      <T x={16} y={216} size={10}>
        website
      </T>
      <T x={96} y={216} size={10}>
        8/12/2028
      </T>
      <Mark x={92} y={203} w={70} h={18} n={4} side="left" />
      <T x={176} y={216} size={10} mono>
        Qk8~xY3…aZ ⧉
      </T>
      <Mark x={172} y={203} w={120} h={18} n={3} side="right" />
      <T x={330} y={216} size={10} mono color={MUTED}>
        6f1c…
      </T>
      <line x1={326} y1={202} x2={386} y2={222} stroke="#b3261e" strokeWidth={2} />
      <line x1={326} y1={222} x2={386} y2={202} stroke="#b3261e" strokeWidth={2} />
      <T x={16} y={256} size={10} color="#b3261e">
        ช่อง Value แสดงครบแค่ครั้งเดียว — ออกจากหน้านี้แล้วจะคัดลอกไม่ได้อีก
      </T>
    </Portal>
  );
}

function ArtSiteUrl() {
  return (
    <svg viewBox="0 0 640 360" role="img" aria-label="URL ของไซต์ SharePoint" className="h-auto w-full rounded-lg border border-[#d4e3e3] bg-white">
      <rect x={0} y={0} width={640} height={30} fill="#eef3f3" />
      {["#f26b5b", "#f5bf4f", "#5fc454"].map((c, i) => (
        <circle key={c} cx={14 + i * 14} cy={15} r={4.5} fill={c} />
      ))}
      <rect x={64} y={7} width={500} height={16} rx={8} fill="#fff" stroke={LINE} />
      <T x={76} y={19} size={10}>
        🔒 https://contoso.sharepoint.com/sites/Website
      </T>
      <T x={302} y={19} size={10} color="#b8c4c5">
        /Shared%20Documents/Forms/AllItems.aspx
      </T>
      <Mark x={72} y={8} w={228} h={14} n={1} side="left" />
      <rect x={0} y={30} width={640} height={30} fill="#036c70" />
      <T x={14} y={49} size={12} bold color="#fff">
        SharePoint
      </T>
      <T x={20} y={98} size={18} bold>
        Website
      </T>
      <T x={20} y={118} size={10} color={MUTED}>
        Home · Documents · Pages · Site contents
      </T>
      <rect x={20} y={136} width={600} height={1} fill={LINE} />
      <T x={20} y={162} size={12} bold>
        Documents
      </T>
      <Mark x={18} y={149} w={72} h={18} n={2} side="right" />
      {["📁 Website", "📁 Uploads", "📄 brochure.pdf"].map((f, i) => (
        <T key={f} x={28} y={192 + i * 24} size={11}>
          {f}
        </T>
      ))}
      <T x={300} y={192} size={10} color={MUTED}>
        ① คัดลอกเฉพาะส่วนถึง /sites/ชื่อไซต์
      </T>
      <T x={300} y={210} size={10} color={MUTED}>
        (ส่วนท้ายถ้าติดมา ระบบตัดให้เอง)
      </T>
      <T x={300} y={236} size={10} color={MUTED}>
        ② ชื่อคลังเอกสาร (เช่น Documents)
      </T>
      <T x={300} y={254} size={10} color={MUTED}>
        จะให้เลือกหลังกดทดสอบการเชื่อมต่อ
      </T>
      <T x={300} y={280} size={10} color={MUTED}>
        โฟลเดอร์หลัก เช่น Website/Uploads (ไม่บังคับ)
      </T>
    </svg>
  );
}

function ArtFinish() {
  const field = (x: number, y: number, w: number, label: string, value: string, n?: number) => (
    <g>
      <T x={x} y={y} size={10} bold>
        {label}
      </T>
      <rect x={x} y={y + 6} width={w} height={24} rx={5} fill="#fff" stroke="#c4d7d7" />
      <T x={x + 8} y={y + 22} size={10} mono color={MUTED}>
        {value}
      </T>
      {n !== undefined && <Mark x={x} y={y + 6} w={w} h={24} n={n} side="right" />}
    </g>
  );
  return (
    <svg viewBox="0 0 640 360" role="img" aria-label="ขั้นตอนสุดท้ายในหน้านี้" className="h-auto w-full rounded-lg border border-[#d4e3e3] bg-[#eef5f5]">
      <T x={24} y={34} size={15} bold>
        การเชื่อมต่อ (หน้านี้)
      </T>
      {field(24, 60, 280, "Directory (tenant) ID", "72f988bf-…")}
      {field(324, 60, 280, "Application (client) ID", "1b7c4f2e-…")}
      {field(24, 112, 280, "Client secret (Value)", "••••••••••")}
      {field(324, 112, 280, "วันหมดอายุของ secret", "2028-12-08")}
      {field(24, 164, 580, "URL ของไซต์ SharePoint", "https://contoso.sharepoint.com/sites/Website")}
      <Btn x={24} y={214} w={130} label="ทดสอบการเชื่อมต่อ" />
      <Mark x={24} y={214} w={130} h={24} n={1} side="left" />
      <rect x={170} y={214} width={260} height={24} rx={5} fill="#e3f4e8" />
      <T x={180} y={230} size={10} color="#1b6e3c">
        เชื่อมต่อได้ — ไซต์ “Website” · พบคลังเอกสาร 1 รายการ
      </T>
      {field(24, 260, 280, "คลังเอกสาร (Document library)", "Documents ▾", 2)}
      <rect x={324} y={270} width={14} height={14} rx={3} fill="#008080" />
      <T x={327} y={281} size={10} color="#fff">
        ✓
      </T>
      <T x={346} y={281} size={10} bold>
        เปิดใช้งานการเชื่อมต่อ SharePoint
      </T>
      <Mark x={322} y={268} w={210} h={18} n={3} side="right" />
      <rect x={24} y={312} width={150} height={28} rx={6} fill="#008080" />
      <T x={40} y={330} size={11} bold color="#fff">
        บันทึกการเชื่อมต่อ
      </T>
      <Mark x={24} y={312} w={150} h={28} n={4} side="right" />
    </svg>
  );
}

/* ---------- เนื้อหาแต่ละขั้น ---------- */

type Step = {
  title: string;
  art: ReactNode;
  body: ReactNode;
  fields?: { id: string; label: string }[];
  link?: { href: string; label: string };
  optional?: string;
  /** คำเตือน / หมายเหตุด้านความปลอดภัยใต้เนื้อหา */
  note?: ReactNode;
};

function CopyBox({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="relative mt-2">
      <pre className="overflow-x-auto rounded-lg bg-[#10292b] p-3 pr-20 text-xs leading-relaxed text-[#e6f2f2]">{text}</pre>
      <button
        type="button"
        className="absolute right-2 top-2 rounded-md bg-white/10 px-2.5 py-1 text-xs text-white hover:bg-white/20"
        onClick={() =>
          navigator.clipboard?.writeText(text).then(() => {
            setDone(true);
            setTimeout(() => setDone(false), 1500);
          })
        }
      >
        {done ? "คัดลอกแล้ว" : "คัดลอก"}
      </button>
    </div>
  );
}

function siteLookup(siteUrl: string) {
  try {
    const u = new URL(siteUrl);
    const m = u.pathname.match(/^\/(sites|teams)\/[^/]+/i);
    return `https://graph.microsoft.com/v1.0/sites/${u.hostname}:${m ? m[0] : "/sites/ชื่อไซต์"}`;
  } catch {
    return "https://graph.microsoft.com/v1.0/sites/contoso.sharepoint.com:/sites/ชื่อไซต์";
  }
}

function buildSteps(clientId: string, siteUrl: string): Step[] {
  const body = JSON.stringify(
    { roles: ["write"], grantedToIdentities: [{ application: { id: clientId || "<Application (client) ID>", displayName: "Absolute Website" } }] },
    null,
    2
  );
  return [
    {
      title: "เปิด Microsoft Entra",
      art: <ArtOpenEntra />,
      body: (
        <ol className="list-decimal space-y-1.5 pl-5">
          <li>
            เข้า <b>entra.microsoft.com</b> ด้วยบัญชีผู้ดูแล Microsoft 365 (ต้องเป็น Global Administrator หรือ Application Administrator)
          </li>
          <li>
            เมนูซ้าย <b>Entra ID</b> › <b>App registrations</b> แล้วกด <b>New registration</b>
          </li>
        </ol>
      ),
      link: { href: "https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade", label: "เปิด App registrations" },
    },
    {
      title: "สร้างแอป (Register)",
      art: <ArtRegister />,
      body: (
        <ol className="list-decimal space-y-1.5 pl-5">
          <li>
            ตั้งชื่อแอป เช่น <b>Absolute Website</b> (ชื่ออะไรก็ได้ ไว้จำเอง)
          </li>
          <li>
            Supported account types เลือก <b>Single tenant</b> (ค่าเริ่มต้น)
          </li>
          <li>
            Redirect URI เว้นว่าง แล้วกด <b>Register</b>
          </li>
        </ol>
      ),
    },
    {
      title: "คัดลอก Client ID และ Tenant ID",
      art: <ArtOverview />,
      body: (
        <>
          <p>หลังกด Register ระบบจะพาไปหน้า <b>Overview</b> ของแอป ในกล่อง Essentials:</p>
          <ol className="mt-1.5 list-decimal space-y-1.5 pl-5">
            <li>
              <b>Application (client) ID</b> → ใส่ช่อง Application (client) ID
            </li>
            <li>
              <b>Directory (tenant) ID</b> → ใส่ช่อง Directory (tenant) ID
            </li>
          </ol>
          <p className="mt-2 text-[#53696b]">ระวังอย่าใช้ Object ID — ค่าหน้าตาคล้ายกันแต่ใช้ไม่ได้</p>
        </>
      ),
      fields: [
        { id: "ms-tenant", label: "ไปกรอก Tenant ID" },
        { id: "ms-client", label: "ไปกรอก Client ID" },
      ],
    },
    {
      title: "ให้สิทธิ์เข้าถึง SharePoint",
      art: <ArtPermissions />,
      body: (
        <ol className="list-decimal space-y-1.5 pl-5">
          <li>
            เมนูของแอป › <b>API permissions</b> › <b>Add a permission</b>
          </li>
          <li>
            เลือก <b>Microsoft Graph</b>
          </li>
          <li>
            เลือก <b>Application permissions</b> (ไม่ใช่ Delegated) › ค้นคำว่า Sites › ติ๊ก <b>Sites.Selected</b> เท่านั้น
            (เข้าได้เฉพาะไซต์ที่อนุญาตในขั้นถัดไป) › Add permissions
          </li>
          <li>
            กด <b>Grant admin consent for …</b> จนสถานะเป็น <span className="text-[#1b6e3c]">✔ Granted</span>
          </li>
        </ol>
      ),
      note: (
        <p className="mt-3 rounded-lg border border-[#f0c9c4] bg-[#fdf3f2] px-3 py-2 text-[#8c1d18]">
          <b>ไม่แนะนำ</b> Sites.ReadWrite.All หรือ Files.ReadWrite.All — เป็นสิทธิ์ทั้งองค์กร ถ้า Client secret รั่ว ผู้ไม่หวังดีอ่าน/เขียนไฟล์ได้ทุกไซต์และ
          OneDrive ของทุกคน ใช้ Sites.Selected แล้วอนุญาตเฉพาะไซต์ที่ใช้เก็บไฟล์ของเว็บไซต์ · โหมด OneDrive ต้องใช้ Files.ReadWrite.All
          (ทั้งองค์กร) จึงไม่แนะนำ ถ้าจำเป็นต้องใช้ ให้ใช้บัญชีบริการแยก (เช่น files@บริษัท) ที่ไม่มีไฟล์อื่น
        </p>
      ),
    },
    {
      title: "อนุญาตแอปกับไซต์ (Sites.Selected)",
      art: <ArtSitesSelected />,
      body: (
        <>
          <p>
            Sites.Selected ยังไม่ให้เข้าไซต์ไหนเลย ผู้ดูแล SharePoint ต้องอนุญาตแอปกับไซต์ที่จะใช้ ทำได้ใน <b>Graph Explorer</b>:
          </p>
          <ol className="mt-1.5 list-decimal space-y-1.5 pl-5">
            <li>
              Sign in ด้วยบัญชีผู้ดูแล › แท็บ <b>Modify permissions</b> › Consent สิทธิ์ <b>Sites.FullControl.All</b> (ขั้น 0 ในภาพ)
            </li>
            <li>
              หา site-id: เลือก <b>GET</b> แล้ววาง URL นี้ กด Run query คัดลอกค่า <code>id</code> จากผลลัพธ์
              <CopyBox text={siteLookup(siteUrl)} />
            </li>
            <li>
              เปลี่ยนเป็น <b>POST</b> ใส่ URL <code>https://graph.microsoft.com/v1.0/sites/&#123;site-id&#125;/permissions</code> (แทน
              &#123;site-id&#125; ด้วยค่าที่ได้) วาง Request body นี้แล้ว Run query — ต้องได้ <b>201 Created</b>
              <CopyBox text={body} />
            </li>
          </ol>
          {!clientId && <p className="mt-2 text-[#9a5b00]">กรอก Application (client) ID ในฟอร์มก่อน แล้วเปิดคู่มือใหม่ ค่าใน body จะเติมให้อัตโนมัติ</p>}
        </>
      ),
      link: { href: "https://developer.microsoft.com/graph/graph-explorer", label: "เปิด Graph Explorer" },
    },
    {
      title: "สร้าง Client secret",
      art: <ArtSecret />,
      body: (
        <ol className="list-decimal space-y-1.5 pl-5">
          <li>
            เมนูของแอป › <b>Certificates &amp; secrets</b> › แท็บ Client secrets › <b>New client secret</b>
          </li>
          <li>ใส่คำอธิบาย เลือกอายุ (สูงสุด 24 เดือน) แล้วกด Add</li>
          <li>
            คัดลอกค่าในคอลัมน์ <b>Value</b> ทันที — <span className="text-[#b3261e]">ไม่ใช่ Secret ID</span> และจะเห็นค่าเต็มแค่ครั้งเดียว
          </li>
          <li>จดวันในคอลัมน์ Expires มาใส่ช่องวันหมดอายุ เพื่อให้ระบบเตือนก่อนหมดอายุ</li>
        </ol>
      ),
      note: (
        <p className="mt-3 text-[#53696b]">
          ความปลอดภัย: เลือกอายุ secret ให้สั้นที่สุดที่ดูแลได้ และหมุนเวียนก่อนหมดอายุ · Microsoft แนะนำให้ใช้ <b>certificate</b> แทน client secret
          สำหรับแอปที่ทำงานบนเซิร์ฟเวอร์ (หน้าตั้งค่านี้ยังรองรับเฉพาะ client secret) · ค่าที่กรอกถูกเข้ารหัสด้วย SECRET_BOX_KEY ของเซิร์ฟเวอร์
        </p>
      ),
      fields: [
        { id: "ms-secret", label: "ไปกรอก Client secret" },
        { id: "ms-expiry", label: "ไปกรอกวันหมดอายุ" },
      ],
    },
    {
      title: "คัดลอก URL ไซต์ SharePoint",
      art: <ArtSiteUrl />,
      body: (
        <ol className="list-decimal space-y-1.5 pl-5">
          <li>
            เปิดไซต์ SharePoint ที่จะเก็บไฟล์ แล้วคัดลอก URL จากแถบที่อยู่ เช่น <code>https://contoso.sharepoint.com/sites/Website</code>
          </li>
          <li>คลังเอกสาร (เช่น Documents) ไม่ต้องพิมพ์ — ระบบจะให้เลือกหลังกดทดสอบ</li>
        </ol>
      ),
      fields: [
        { id: "ms-site", label: "ไปกรอก URL ไซต์" },
        { id: "ms-folder", label: "ไปกรอกโฟลเดอร์หลัก" },
      ],
    },
    {
      title: "ทดสอบและบันทึก",
      art: <ArtFinish />,
      body: (
        <ol className="list-decimal space-y-1.5 pl-5">
          <li>
            กด <b>ทดสอบการเชื่อมต่อ</b> — ถ้าไม่ผ่าน ระบบจะบอกว่าค่าไหนผิด
          </li>
          <li>เลือกคลังเอกสาร</li>
          <li>
            ติ๊ก <b>เปิดใช้งานการเชื่อมต่อ SharePoint</b>
          </li>
          <li>
            กด <b>บันทึกการเชื่อมต่อ</b> (ระบบตรวจการเชื่อมต่ออีกครั้งก่อนบันทึก)
          </li>
        </ol>
      ),
    },
  ];
}

/* ---------- ปุ่ม + หน้าต่าง ---------- */

export default function MicrosoftSetupGuide({ className = "" }: { className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [i, setI] = useState(0);
  const [ctx, setCtx] = useState({ clientId: "", siteUrl: "" });

  const open = () => {
    // อ่านค่าที่กรอกในฟอร์มตอนเปิด เพื่อเติมในตัวอย่างคำสั่ง Graph Explorer
    const val = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value.trim() ?? "";
    setCtx({ clientId: val("ms-client"), siteUrl: val("ms-site") });
    dialog.current?.showModal();
  };
  const close = () => dialog.current?.close();
  const goTo = (id: string) => {
    close();
    const el = document.getElementById(id) as HTMLInputElement | null;
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.focus({ preventScroll: true });
  };

  const steps = buildSteps(ctx.clientId, ctx.siteUrl);
  const step = steps[i];
  const last = i === steps.length - 1;

  return (
    <>
      <button
        type="button"
        onClick={open}
        className={
          "inline-flex h-10 items-center gap-2 rounded-lg border border-[#008080] bg-white px-4 text-sm font-medium text-[#006666] " +
          "hover:bg-[#e6f3f3] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/30 " +
          className
        }
      >
        <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden="true">
          <circle cx="10" cy="10" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M7.6 7.6a2.4 2.4 0 1 1 3.3 2.2c-.6.3-.9.7-.9 1.3v.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="10" cy="14.4" r="1" fill="currentColor" />
        </svg>
        วิธีหาค่าที่ต้องกรอก
      </button>

      <dialog
        ref={dialog}
        aria-labelledby="ms-guide-title"
        onClick={(e) => e.target === e.currentTarget && close()}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(980px,calc(100vw-2rem))] overflow-hidden rounded-2xl bg-white p-0 text-[#10292b] shadow-2xl backdrop:bg-[#10292b]/50"
      >
        <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
          <header className="flex items-start justify-between gap-4 border-b border-[#d4e3e3] px-5 py-4 md:px-6">
            <div>
              <p className="text-xs font-medium text-[#008080]">คู่มือเชื่อมต่อ Microsoft SharePoint · ทำครั้งเดียว ใช้เวลาประมาณ 10 นาที</p>
              <h2 id="ms-guide-title" className="mt-0.5 text-xl font-semibold">
                ขั้นที่ {i + 1}/{steps.length} · {step.title}
              </h2>
              {step.optional && <p className="mt-0.5 text-sm text-[#9a5b00]">{step.optional}</p>}
            </div>
            <button
              type="button"
              onClick={close}
              aria-label="ปิด"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-xl text-[#53696b] hover:bg-[#eef5f5] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/30"
            >
              ×
            </button>
          </header>

          <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[190px_1fr]">
            {/* รายการขั้น */}
            <nav aria-label="ขั้นตอน" className="hidden border-r border-[#d4e3e3] bg-[#f6fafa] p-3 md:block">
              <ol className="space-y-1">
                {steps.map((s, n) => (
                  <li key={s.title}>
                    <button
                      type="button"
                      onClick={() => setI(n)}
                      aria-current={n === i ? "step" : undefined}
                      className={`flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-sm ${
                        n === i ? "bg-[#008080] text-white" : "text-[#3d5456] hover:bg-[#e6f0f0]"
                      }`}
                    >
                      <span
                        className={`mt-px grid h-5 w-5 shrink-0 place-items-center rounded-full text-xs font-semibold ${
                          n === i ? "bg-white text-[#008080]" : n < i ? "bg-[#008080] text-white" : "bg-[#d4e3e3] text-[#3d5456]"
                        }`}
                      >
                        {n < i ? "✓" : n + 1}
                      </span>
                      <span className="leading-snug">{s.title}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </nav>

            {/* เนื้อหา */}
            <div className="min-w-0 p-5 md:p-6">
              {step.art}
              <div className="mt-4 text-sm leading-relaxed text-[#2a4244]">
                {step.body}
                {step.note}
              </div>
              {(step.fields || step.link) && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {step.link && (
                    <a
                      href={step.link.href}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-9 items-center rounded-lg bg-[#0f6cbd] px-3.5 text-sm font-medium text-white hover:bg-[#0c5aa0]"
                    >
                      {step.link.label} ↗
                    </a>
                  )}
                  {step.fields?.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => goTo(f.id)}
                      className="inline-flex h-9 items-center rounded-lg border border-[#c4d7d7] bg-white px-3.5 text-sm hover:bg-[#f3f9f9]"
                    >
                      {f.label} →
                    </button>
                  ))}
                </div>
              )}
              <p className="mt-4 text-xs text-[#8aa0a2]">ภาพเป็นแผนผังจำลอง หน้าจอจริงของ Microsoft อาจต่างเล็กน้อย — ดูจุดที่มีกรอบสีส้มตามหมายเลข</p>
            </div>
          </div>

          <footer className="flex items-center justify-between gap-3 border-t border-[#d4e3e3] px-5 py-3 md:px-6">
            <button
              type="button"
              onClick={() => setI((n) => Math.max(0, n - 1))}
              disabled={i === 0}
              className="h-10 rounded-lg border border-[#c4d7d7] bg-white px-4 text-sm font-medium hover:bg-[#f3f9f9] disabled:opacity-40"
            >
              ← ก่อนหน้า
            </button>
            <div className="flex gap-1.5 md:hidden" aria-hidden="true">
              {steps.map((s, n) => (
                <span key={s.title} className={`h-1.5 w-4 rounded-full ${n === i ? "bg-[#008080]" : "bg-[#d4e3e3]"}`} />
              ))}
            </div>
            <button
              type="button"
              onClick={() => (last ? close() : setI((n) => n + 1))}
              className="h-10 rounded-lg bg-[#008080] px-5 text-sm font-semibold text-white hover:bg-[#006666]"
            >
              {last ? "เริ่มกรอกเลย" : "ถัดไป →"}
            </button>
          </footer>
        </div>
      </dialog>
    </>
  );
}
