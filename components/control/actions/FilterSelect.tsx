"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** dropdown ตัวกรองที่เปลี่ยน ?param= ใน URL */
export default function FilterSelect({
  param, options, value, width, className = "select", centered = false,
}: {
  param: string; options: { value: string; label: string }[]; value?: string; width?: number | string; className?: string; centered?: boolean;
}) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const current = value ?? sp.get(param) ?? options[0]?.value ?? "";
  return (
    <div className={`${className} ${centered ? "centered" : ""}`} style={width ? { width } : undefined}>
      <select
        value={current}
        aria-label={param}
        onChange={(e) => {
          const q = new URLSearchParams(sp.toString());
          if (e.target.value) q.set(param, e.target.value); else q.delete(param);
          q.delete("page");
          router.push(`${path}${q.toString() ? `?${q}` : ""}`);
        }}
      >
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}
