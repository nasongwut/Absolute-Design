"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// แท็บของเมนู "ตั้งค่าระบบ" (แต่ละแท็บเป็นหน้าของตัวเอง URL เดิมใช้ได้)
const TABS = [
  { href: "/ab-admin/settings/company", label: "ข้อมูลบริษัท" },
  { href: "/ab-admin/settings/microsoft", label: "ตั้งค่า Key ต่างๆ" },
  { href: "/ab-admin/settings/storage", label: "ตั้งค่าการจัดเก็บข้อมูล" },
];

export default function SettingsTabs() {
  const path = usePathname();
  return (
    <nav aria-label="ตั้งค่าระบบ" className="mb-2 flex gap-1 overflow-x-auto border-b border-[#d4e3e3]">
      {TABS.map((t) => {
        const on = path === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={on ? "page" : undefined}
            className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
              on ? "border-[#008080] text-[#006666]" : "border-transparent text-[#53696b] hover:text-[#10292b]"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
