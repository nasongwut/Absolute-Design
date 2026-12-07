// ชิ้นส่วน UI ที่ใช้ร่วมกันทุกหน้า
export function Select({
  options, value, className = "", width,
}: { options: string[]; value?: string; className?: string; width?: number | string }) {
  return (
    <div className={`select ${className}`} style={width ? { width } : undefined}>
      <select defaultValue={value ?? options[0]}>
        {options.map((o) => <option key={o}>{o}</option>)}
      </select>
    </div>
  );
}

export const YEARS = ["ทุกปี", "2569 / 2026", "2568 / 2025", "ยังไม่ระบุปี"];

export function PageHead({ title, year = true, light = false, right }: { title: string; year?: boolean; light?: boolean; right?: React.ReactNode }) {
  return (
    <div className="page-head">
      <h1 className={`page-title ${light ? "teal-light" : ""}`}>{title}</h1>
      {right ?? (year && <Select className="year" options={YEARS} value="2569 / 2026" />)}
    </div>
  );
}

/** สร้างลิงก์หน้า โดยคง query เดิมไว้ */
export function pageHref(query: Record<string, string | undefined>, page: number) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v && k !== "page") q.set(k, v);
  if (page > 1) q.set("page", String(page));
  const s = q.toString();
  return s ? `?${s}` : "?";
}

export function Pager({ page = 1, pages = 1, total, query = {}, label = "รายการต่อหน้า" }: { page?: number; pages?: number; total: number; query?: Record<string, string | undefined>; label?: React.ReactNode }) {
  return (
    <div className="pager">
      <div className="per">
        <span className="muted" style={{ color: "var(--text-2)" }}>{label}</span>
        <Select options={["20"]} width={84} />
      </div>
      <div className="nav">
        {page > 1 ? <a className="btn sm" style={{ fontSize: 12 }} href={pageHref(query, page - 1)}>ก่อนหน้า</a> : <span className="btn sm ghost-disabled" style={{ fontSize: 12 }}>ก่อนหน้า</span>}
        <span>{page} / {pages} · {total} รายการ</span>
        {page < pages ? <a className="btn sm" style={{ fontSize: 12 }} href={pageHref(query, page + 1)}>ถัดไป</a> : <span className="btn sm ghost-disabled" style={{ fontSize: 12 }}>ถัดไป</span>}
      </div>
    </div>
  );
}

/** ช่องค้นหา (ส่งเป็น ?q=) */
export function SearchBox({ q, placeholder, style }: { q?: string; placeholder: string; style?: React.CSSProperties }) {
  return (
    <form method="get" className="grow" style={{ display: "flex", ...style }}>
      <input className="input" name="q" defaultValue={q ?? ""} placeholder={placeholder} />
    </form>
  );
}

export const fmt = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function Dots() {
  return <span style={{ letterSpacing: 1, fontWeight: 700, fontSize: 11 }}>•••</span>;
}
