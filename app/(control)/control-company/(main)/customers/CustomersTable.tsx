"use client";
import { useEffect, useState } from "react";
import Modal from "@/components/control/actions/Modal";
import FormModal, { type ActionResult, type Field } from "@/components/control/actions/FormModal";
import { ActionButton } from "@/components/control/actions/ActionMenu";
import type { CustomerDetail } from "@/lib/control/actions/customer-detail";

export type CustomerRow = {
  id: string; code: string; name: string; branch: string | null; taxId: string | null; address: string | null; postalCode: string | null;
  creditDays: number | null; billingCycle: string | null; chequeCycle: string | null; whtRate: number | null;
  contactName: string | null; phone: string | null; email: string | null; note: string | null; logoUrl: string | null; pinned: boolean;
};

const dash = (v: unknown) => (v == null || v === "" ? "—" : String(v));
const TH_MONTH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const thd = (v: string | null | undefined) => {
  if (!v) return "—";
  const d = new Date(v);
  return `${d.getUTCDate()} ${TH_MONTH[d.getUTCMonth()]} ${d.getUTCFullYear() + 543}`;
};
const thdt = (v: string | null | undefined) => {
  if (!v) return "—";
  const d = new Date(v);
  return `${thd(v)} ${d.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" })} น.`;
};
const money = (n: number | null | undefined) => (n == null ? "—" : n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
type Tab = "info" | "qt" | "jobs" | "sr" | "docs";
const initials = (name: string) => {
  const t = name.replace(/^(บริษัท|ห้างหุ้นส่วนจำกัด)\s*/, "");
  // ตัดตามตัวอักษรที่มองเห็น (สระ/วรรณยุกต์ไทยไม่หลุดออกจากพยัญชนะ)
  const seg = typeof Intl !== "undefined" && "Segmenter" in Intl ? Array.from(new Intl.Segmenter("th", { granularity: "grapheme" }).segment(t), (x) => x.segment) : Array.from(t);
  return seg.slice(0, 2).join("");
};

function Logo({ c, size = 52 }: { c: CustomerRow; size?: number }) {
  return (
    <div className="cust-logo" style={{ width: Math.round(size * 1.5), height: size }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {c.logoUrl ? <img src={c.logoUrl} alt="" /> : <span>{initials(c.name)}</span>}
    </div>
  );
}

/** ตารางลูกค้าแบบย่อ — คลิกแถวเพื่อเปิดดูรายละเอียดทั้งหมด แล้วกด "แก้ไขข้อมูล" ในกล่องเพื่อแก้ */
export default function CustomersTable({
  customers, fields, save, remove, togglePin, loadDetail, can = { edit: true, delete: true },
}: {
  customers: CustomerRow[];
  fields: Field[];
  save: (fd: FormData) => Promise<ActionResult>;
  remove: (id: string) => Promise<ActionResult>;
  togglePin: (id: string) => Promise<ActionResult>;
  loadDetail: (id: string) => Promise<CustomerDetail | null>;
  /** สิทธิ์ของผู้ใช้ (ซ่อนปุ่มที่ใช้ไม่ได้ — server action ตรวจซ้ำเสมอ) */
  can?: { edit: boolean; delete: boolean };
}) {
  const [viewId, setViewId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const view = customers.find((c) => c.id === viewId) ?? null;
  const edit = customers.find((c) => c.id === editId) ?? null;

  const [tab, setTab] = useState<Tab>("info");
  const [detail, setDetail] = useState<{ id: string; data: CustomerDetail | null; error?: boolean } | null>(null);
  const open = (id: string) => { setTab("info"); setViewId(id); };

  // โหลดข้อมูลที่เกี่ยวข้อง (ใบเสนอราคา งาน เอกสาร ฯลฯ) ทุกครั้งที่เปิดกล่อง หรือข้อมูลลูกค้าเปลี่ยน
  const stamp = view ? `${view.id}|${view.pinned}|${view.code}` : "";
  useEffect(() => {
    if (!viewId) return;
    let alive = true;
    loadDetail(viewId).then((data) => alive && setDetail({ id: viewId, data }), () => alive && setDetail({ id: viewId, data: null, error: true }));
    return () => { alive = false; };
  }, [viewId, stamp, loadDetail]);
  const d = detail && detail.id === viewId ? detail : null;
  const initial = (c: CustomerRow) => ({ ...c, whtRate: c.whtRate == null ? null : String(c.whtRate) });

  return (
    <>
      <div className="table-wrap" style={{ maxHeight: 620 }}>
        <table className="tbl cust-tbl">
          <thead>
            <tr>
              <th style={{ width: 110 }}>โลโก้</th>
              <th style={{ width: 120 }}>Customer ID</th>
              <th style={{ textAlign: "left" }}>ชื่อลูกค้า</th>
              <th style={{ width: 130 }}>Credit Term (วัน)</th>
              <th style={{ width: 170 }}>ผู้ติดต่อ</th>
              <th style={{ width: 150 }}>โทรศัพท์</th>
              <th style={{ width: 70 }} aria-label="เปิด" />
            </tr>
          </thead>
          <tbody>
            {customers.length === 0 && <tr><td colSpan={7} className="empty">ไม่พบลูกค้า</td></tr>}
            {customers.map((c) => (
              <tr key={c.id} className="row-click" tabIndex={0} role="button" aria-label={`เปิดข้อมูล ${c.name}`}
                onClick={() => open(c.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(c.id); } }}>
                <td><Logo c={c} size={40} /></td>
                <td><span className="link">{c.pinned ? "★ " : ""}{c.code}</span></td>
                <td style={{ textAlign: "left", lineHeight: 1.6 }}>{c.name}{c.branch && <span className="sub" style={{ marginTop: 2 }}>{c.branch}</span>}</td>
                <td>{dash(c.creditDays)}</td>
                <td>{dash(c.contactName)}</td>
                <td>{dash(c.phone)}</td>
                <td className="muted" aria-hidden>›</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ---------- ดูรายละเอียด ---------- */}
      <Modal open={!!view} onClose={() => setViewId(null)} width={1040} title={view ? `ลูกค้า · ${view.code}` : ""}
        footer={view && (
          <>
            {can.delete && (
              <ActionButton label="ลบ" className="btn danger" danger run={remove.bind(null, view.id)}
                confirm={`ลบลูกค้า ${view.code} ${view.name}? ลบแล้วกู้คืนไม่ได้`} />
            )}
            <span style={{ flex: 1 }} />
            {can.edit && <ActionButton label={view.pinned ? "เลิกปักหมุด" : "ปักหมุด"} className="btn" run={togglePin.bind(null, view.id)} />}
            {can.edit && <button className="btn primary" onClick={() => { setEditId(view.id); setViewId(null); }}>แก้ไขข้อมูล</button>}
          </>
        )}>
        {view && (
          <>
            <div className="cust-head">
              <Logo c={view} size={64} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="cust-name">{view.pinned ? "★ " : ""}{view.name}</div>
                <div className="muted">{[view.code, view.branch, view.taxId && `TAX ID ${view.taxId}`].filter(Boolean).join(" · ")}</div>
              </div>
            </div>

            <div className="cust-stats">
              <Stat label="ยอดขาย (ใบกำกับ/ขายสด)" value={d?.data ? money(d.data.stats.sales) : "…"} />
              <Stat label="รับชำระแล้ว" value={d?.data ? money(d.data.stats.received) : "…"} />
              <Stat label="ค้างชำระ" value={d?.data ? money(d.data.stats.outstanding) : "…"} sub={d?.data ? `${d.data.stats.outstandingCount} ใบ` : ""} tone={d?.data?.stats.outstanding ? "amber" : undefined} />
              <Stat label="เกินกำหนดชำระ" value={d?.data ? money(d.data.stats.overdue) : "…"} sub={d?.data ? `${d.data.stats.overdueCount} ใบ` : ""} tone={d?.data?.stats.overdue ? "red" : undefined} />
            </div>

            <div className="cust-tabs" role="tablist">
              {([
                ["info", "ข้อมูลลูกค้า", null],
                ["qt", "ใบเสนอราคา", d?.data?.stats.quotations],
                ["jobs", "งาน / PO", d?.data?.stats.jobs],
                ["sr", "Service Report", d?.data?.stats.serviceReports],
                ["docs", "เอกสาร", d?.data?.stats.documents],
              ] as [Tab, string, number | null | undefined][]).map(([k, label, count]) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
                  {label}{count != null && <span className="cnt">{count}</span>}
                </button>
              ))}
            </div>

            {tab === "info" && (
              <dl className="kv cust-kv">
                <dt>รหัสลูกค้า</dt><dd>{view.code}</dd>
                <dt>ชื่อลูกค้า</dt><dd>{view.name}</dd>
                <dt>สำนักงาน / สาขา</dt><dd>{dash(view.branch)}</dd>
                <dt>เลขประจำตัวผู้เสียภาษี</dt><dd>{dash(view.taxId)}</dd>
                <dt>ที่อยู่</dt><dd>{dash(view.address)}</dd>
                <dt>รหัสไปรษณีย์</dt><dd>{dash(view.postalCode)}</dd>
                <dt>Credit Term</dt><dd>{view.creditDays != null ? `${view.creditDays} วัน` : "—"}</dd>
                <dt>รอบวางบิล</dt><dd>{view.billingCycle ? `วันที่ ${view.billingCycle} ของทุกเดือน` : "—"}</dd>
                <dt>รอบรับเช็ค/โอน</dt><dd>{view.chequeCycle ? `วันที่ ${view.chequeCycle} ของทุกเดือน` : "—"}</dd>
                <dt>หัก ณ ที่จ่าย (WHT)</dt><dd>{view.whtRate != null ? `${view.whtRate}%` : "—"}</dd>
                <dt>ผู้ติดต่อ</dt><dd>{dash(view.contactName)}</dd>
                <dt>โทรศัพท์</dt><dd>{view.phone ? <a className="link" href={`tel:${view.phone.replace(/[^\d+]/g, "")}`}>{view.phone}</a> : "—"}</dd>
                <dt>อีเมล</dt><dd>{view.email ? <a className="link" href={`mailto:${view.email}`}>{view.email}</a> : "—"}</dd>
                <dt>หมายเหตุ</dt><dd style={{ whiteSpace: "pre-wrap" }}>{dash(view.note)}</dd>
                <dt>ลูกค้าปักหมุด</dt><dd>{view.pinned ? "ใช่ (แสดงก่อนในรายการเลือกลูกค้า)" : "ไม่"}</dd>
                <dt>ไฟล์โลโก้</dt><dd>{d?.data ? dash(d.data.meta.logoFile) : "…"}</dd>
                <dt>ใบเสนอราคา</dt><dd>{d?.data ? `${d.data.stats.quotations} ใบ · มูลค่ารวม ${money(d.data.stats.quotationTotal)} บาท` : "…"}</dd>
                <dt>งาน / PO</dt><dd>{d?.data ? `${d.data.stats.jobs} งาน · ยังไม่ปิด ${d.data.stats.openJobs} งาน` : "…"}</dd>
                <dt>เคลื่อนไหวล่าสุด</dt><dd>{d?.data ? thd(d.data.meta.lastActivity) : "…"}</dd>
                <dt>สร้างเมื่อ</dt><dd>{d?.data ? thdt(d.data.meta.createdAt) : "…"}</dd>
                <dt>แก้ไขล่าสุด</dt><dd>{d?.data ? thdt(d.data.meta.updatedAt) : "…"}</dd>
              </dl>
            )}

            {tab !== "info" && !d && <p className="muted cust-wait">กำลังโหลด…</p>}
            {tab !== "info" && d?.error && <p className="cust-wait" style={{ color: "#b4473d" }}>โหลดข้อมูลไม่สำเร็จ ลองปิดแล้วเปิดใหม่</p>}

            {tab === "qt" && d?.data && (
              <SubTable empty="ยังไม่มีใบเสนอราคา" total={d.data.stats.quotations} limit={d.data.limit} more={`/control-company/quotations?q=${encodeURIComponent(view.name)}`}
                head={["เลขที่", "วันที่", "รายการแรก", "รวม VAT", "รับสุทธิ", "สถานะ", "งาน", ""]}
                rows={d.data.quotations.map((q) => [
                  <span key="n" className="link">{q.number}</span>, thd(q.date), <span key="f" className="clip">{q.firstLine || "—"}</span>,
                  money(q.total), money(q.net), q.status, q.hasJob ? "มีงานแล้ว" : "—",
                  <a key="p" className="btn sm" href={`/control-company/print/quotations/${q.id}`} target="_blank" rel="noreferrer">PDF</a>,
                ])} />
            )}
            {tab === "jobs" && d?.data && (
              <SubTable empty="ยังไม่มีงาน" total={d.data.stats.jobs} limit={d.data.limit} more={`/control-company/jobs?view=all&q=${encodeURIComponent(view.name)}`}
                head={["งาน", "ใบเสนอราคา", "PO", "วันที่ PO", "ส่งมอบ", "มูลค่า", "เอกสาร", "สถานะ"]}
                rows={d.data.jobs.map((j) => [
                  <span key="t" className="clip">{j.title}</span>, dash(j.quotation), dash(j.poNumber), thd(j.poDate),
                  thd(j.deliveredAt ?? j.shipDate), money(j.amount), j.docs ? `${j.docs} ใบ` : "—",
                  <span key="s" className={`status ${j.closed ? "gray" : "amber"}`}>{j.status}</span>,
                ])} />
            )}
            {tab === "sr" && d?.data && (
              <SubTable empty="ยังไม่มี Service Report" total={d.data.stats.serviceReports} limit={d.data.limit} more={`/control-company/services?q=${encodeURIComponent(view.name)}`}
                head={["เลขที่", "วันที่", "งาน / เครื่อง", "Part No.", "Serial No.", "ประกัน", "ไฟล์", ""]}
                rows={d.data.serviceReports.map((r) => [
                  <span key="n" className="link">{r.number}</span>, thd(r.date), <span key="j" className="clip">{r.jobTitle}</span>,
                  dash(r.partNo), dash(r.serialNo), r.warrantyUntil ? `${r.warranty} (ถึง ${thd(r.warrantyUntil)})` : r.warranty,
                  r.files ? `${r.files} ไฟล์` : "—",
                  <a key="p" className="btn sm" href={`/control-company/print/services/${r.id}`} target="_blank" rel="noreferrer">PDF</a>,
                ])} />
            )}
            {tab === "docs" && d?.data && (
              <SubTable empty="ยังไม่มีเอกสาร" total={d.data.stats.documents} limit={d.data.limit}
                head={["ประเภท", "เลขที่", "วันที่", "ครบกำหนด", "ยอดรวม", "อ้างอิง", "สถานะ"]}
                rows={d.data.documents.map((x) => [
                  x.kind, <a key="n" className="link" href={x.href}>{x.number}</a>, thd(x.date),
                  <span key="due" style={x.overdue ? { color: "#b4473d", fontWeight: 600 } : undefined}>{thd(x.dueDate)}{x.overdue ? " (เกินกำหนด)" : ""}</span>,
                  money(x.total), <span key="r" className="clip">{dash(x.refs)}</span>,
                  <span key="s" className={`status ${x.tone}`}>{x.status}{x.paidAt ? ` ${thd(x.paidAt)}` : ""}</span>,
                ])} />
            )}
          </>
        )}
      </Modal>

      {/* ---------- แก้ไข ---------- */}
      {edit && can.edit && (
        <FormModal open onOpenChange={(v) => !v && setEditId(null)} title={`ลูกค้า · แก้ไขข้อมูล ${edit.code}`}
          fields={fields} action={save} hidden={{ id: edit.id }} initial={initial(edit)} />
      )}
    </>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "amber" | "red" }) {
  return (
    <div className={`cust-stat ${tone ?? ""}`}>
      <div className="lbl">{label}</div>
      <div className="val">{value}</div>
      {sub ? <div className="sub2">{sub}</div> : null}
    </div>
  );
}

function SubTable({ head, rows, empty, total, limit, more }: {
  head: string[]; rows: React.ReactNode[][]; empty: string; total: number; limit: number; more?: string;
}) {
  return (
    <>
      <div className="table-wrap cust-sub">
        <table className="tbl">
          <thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={head.length} className="empty">{empty}</td></tr>}
            {rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}
          </tbody>
        </table>
      </div>
      {total > limit && (
        <p className="muted" style={{ marginTop: 8 }}>
          แสดง {limit} รายการล่าสุดจาก {total} รายการ{more && <> · <a className="link" href={more}>ดูทั้งหมด</a></>}
        </p>
      )}
    </>
  );
}
