"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { DatePicker } from "@/components/control/actions/Pickers";

/** ตัวกรองหน้าเอกสาร (สถานะ / แหล่งข้อมูล / ช่วงวันที่) — เปลี่ยน URL */
export function DocFilters({ statuses }: { statuses: { value: string; label: string }[] }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const set = (k: string, v: string) => {
    const q = new URLSearchParams(sp.toString());
    if (v) q.set(k, v); else q.delete(k);
    q.delete("page");
    router.push(`${path}${q.toString() ? `?${q}` : ""}`);
  };
  return (
    <>
      <select value={sp.get("status") ?? ""} onChange={(e) => set("status", e.target.value)} style={{ width: 118 }} aria-label="สถานะ">
        <option value="">แสดงทั้งหมด</option>{statuses.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
      </select>
      <select value={sp.get("source") ?? ""} onChange={(e) => set("source", e.target.value)} style={{ width: 114 }} aria-label="แหล่งข้อมูล">
        <option value="">ทุกแหล่งข้อมูล</option><option value="FLOWACCOUNT">FlowAccount</option><option value="COMPANY_CONTROL">Company Control</option>
      </select>
      <span>วันที่</span>
      <div style={{ width: 140 }}><DatePicker value={sp.get("from") ?? ""} onChange={(v) => set("from", v)} placeholder="ตั้งแต่" className="input dp-sm" /></div>
      <span className="muted">–</span>
      <div style={{ width: 140 }}><DatePicker value={sp.get("to") ?? ""} onChange={(v) => set("to", v)} placeholder="ถึง" className="input dp-sm" /></div>
    </>
  );
}

/** ติ๊กเลือกทั้งหมดในฟอร์มส่งออก */
export function SelectAll({ form }: { form: string }) {
  return (
    <input type="checkbox" aria-label="เลือกทั้งหมด" onChange={(e) => {
      document.querySelectorAll<HTMLInputElement>(`#${form} input[name=ids]`).forEach((c) => (c.checked = e.target.checked));
    }} />
  );
}

/** เปลี่ยนจำนวนต่อหน้า */
export function PerPage() {
  return <select defaultValue="20" aria-label="รายการต่อหน้า"><option>20</option></select>;
}
