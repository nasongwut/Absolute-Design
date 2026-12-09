import { Suspense } from "react";
import { controlPerms } from "@/lib/control/session";
import Link from "next/link";
import { connection } from "next/server";
import { getOverview, PERIODS, type OverviewPeriods } from "@/lib/control/queries";
import { fmt } from "@/components/control/ui";
import FilterSelect from "@/components/control/actions/FilterSelect";
import { ActionMenu, type MenuItem } from "@/components/control/actions/ActionMenu";
import { Donut, StackBars, IncomeExpense } from "./OverviewCharts";

export const metadata = { title: "ภาพรวม" };


function CardHead({ title, menu = false, project = false, links = [] }: { title: string; menu?: boolean; project?: boolean; links?: MenuItem[] }) {
  return (
    <div className="ov-card-head" style={!menu ? { paddingLeft: 22 } : undefined}>
      <h3>{title}</h3>
      {menu && <span className="ham" aria-hidden />}
      <span className="info" style={!menu ? { marginLeft: -10 } : undefined}>i</span>
      <span className="sp" />
      {project && <Link className="lnk" href="/control-company/jobs?view=all">ดูตามโปรเจ็ค</Link>}
      <ActionMenu className="iconbtn" items={links.length ? links : [{ label: "รีเฟรช", href: "/control-company/overview" }]} />
    </div>
  );
}

function Period({ param, value, range }: { param: string; value: string; range: string }) {
  return (
    <>
      <FilterSelect param={param} options={PERIODS} value={value} width={116} />
      <div className="ov-range">{range}</div>
    </>
  );
}

function Legend({ items }: { items: [string, number, string][] }) {
  return (
    <div className="ov-legend">
      {items.map(([label, v, c]) => (
        <span key={label}>
          <i className="dot" style={{ background: c }} />
          {label}: <b className={c === "#008b91" ? "" : "g"}>{fmt(v)}</b>
        </span>
      ))}
    </div>
  );
}

function DueList({ title, label, total, range, rows, param, value, href }: { title: string; label: string; total: number; range: string; rows: [string, string, number, string][]; param: string; value: string; href: string }) {
  return (
    <div className="ov-card">
      <CardHead title={title} links={[{ label: "ดูรายการทั้งหมด", href }]} />
      <div className="ov-card-body" style={{ paddingBottom: 0 }}>
        <Period param={param} value={value} range={range} />
        <div style={{ margin: "34px 0 16px -16px", fontSize: 14, color: "var(--text-2)" }}>
          <i className="dot" style={{ background: "#008b91" }} />
          {label}: <b style={{ fontWeight: 400, color: "var(--primary)" }}>{fmt(total)}</b>
        </div>
      </div>
      <div className="ov-due-head"><span>เอกสาร</span><span>สถานะ</span></div>
      {rows.length === 0 && <div className="ov-due-row muted" style={{ display: "block", fontSize: 13 }}>ไม่มีรายการค้าง</div>}
      {rows.map(([who, doc, amt, due]) => (
        <div className="ov-due-row" key={doc}>
          <div>
            <div className="who">{who}</div>
            <div className="doc">{doc}<span>ครบกำหนด {due}</span></div>
          </div>
          <div className="num" style={{ fontSize: 13 }}>{fmt(amt)}</div>
          <a className="pill-btn" href={`${href}&q=${doc}`}>รอดำเนินการ <span>›</span></a>
        </div>
      ))}
    </div>
  );
}

async function OverviewPageContent({ searchParams }: { searchParams: Promise<OverviewPeriods> }) {
  await connection(); // อ่านข้อมูลจริงทุกครั้ง (Next 16 cacheComponents)
  const can = await controlPerms();
  if (!can.view) return null; // ไม่มีสิทธิ์ → ไม่ดึงข้อมูล (layout แสดงข้อความแจ้ง)
  // ส่งออก CSV ต้องมีสิทธิ์แก้ไข (ตรงกับ /api/control-company/export)
  const csv = (kind: string): MenuItem[] => (can.edit ? [{ label: "ส่งออก CSV", href: `/api/control-company/export/documents?kind=${kind}` }] : []);
  const p = await searchParams;
  const d = await getOverview(p);
  return (
    <>
      <div className="page-head" style={{ marginBottom: 20 }}>
        <h1 className="page-title teal-light" style={{ fontSize: 30 }}>ภาพรวมบริษัท</h1>
        <div className="muted" style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 18 }}>
          ข้อมูลถึง {d.asOf}
          <Link href="/control-company/overview" style={{ color: "var(--primary)", fontSize: 22 }} aria-label="รีเฟรช">↻</Link>
        </div>
      </div>

      <div className="ov-grid">
        <div className="ov-card">
          <CardHead title="ยอดขายตามสินค้า" menu project links={[{ label: "ดูใบกำกับภาษี", href: "/control-company/docs/sales/tax-invoice" }, ...csv("TAX_INVOICE")]} />
          <div className="ov-card-body">
            <Period param="sales" value={p.sales ?? "3"} range={d.salesByProduct.range} />
            <Legend items={[["ยอดขาย", d.salesByProduct.total, "#008b91"]]} />
            <Donut items={d.salesByProduct.items} />
          </div>
        </div>

        <div className="ov-card">
          <CardHead title="สรุปยอดเก็บเงิน" links={[{ label: "ดูใบเสร็จรับเงิน", href: "/control-company/docs/sales/receipt" }]} />
          <div className="ov-card-body">
            <Period param="collect" value={p.collect ?? "3"} range={d.collection.range} />
            <Legend items={[["เก็บเงินแล้ว", d.collection.collected, "#008b91"], ["รายได้รวม", d.collection.total, "#9aa9a9"]]} />
            <StackBars data={d.collection.months} done="collected" total="total" />
          </div>
        </div>

        <div className="ov-card">
          <CardHead title="ค่าใช้จ่ายตามหมวดหมู่" menu project links={[{ label: "ดูค่าใช้จ่าย", href: "/control-company/docs/expenses/expenses" }, ...csv("EXPENSE")]} />
          <div className="ov-card-body">
            <Period param="expense" value={p.expense ?? "3"} range={d.expenseByCat.range} />
            <Legend items={[["ค่าใช้จ่ายรวม", d.expenseByCat.total, "#008b91"]]} />
            <Donut items={d.expenseByCat.items} />
          </div>
        </div>

        <div className="ov-card">
          <CardHead title="สรุปยอดชำระเงิน" links={[{ label: "ดูค่าใช้จ่าย", href: "/control-company/docs/expenses/expenses?status=PAID" }]} />
          <div className="ov-card-body">
            <Period param="pay" value={p.pay ?? "3"} range={d.payment.range} />
            <Legend items={[["ชำระเงินแล้ว", d.payment.paid, "#008b91"], ["ค่าใช้จ่ายรวม", d.payment.total, "#9aa9a9"]]} />
            <StackBars data={d.payment.months} done="paid" total="total" />
          </div>
        </div>

        <div className="ov-card full">
          <CardHead title="รายได้และค่าใช้จ่ายตามเอกสาร" menu links={[{ label: "ดูใบกำกับภาษี", href: "/control-company/docs/sales/tax-invoice" }, { label: "ดูค่าใช้จ่าย", href: "/control-company/docs/expenses/expenses" }]} />
          <div className="ov-card-body">
            <Period param="trend" value={p.trend ?? "ytd"} range={d.incomeExpense.range} />
            <Legend items={[["รายได้รวม", d.incomeExpense.income, "#008b91"], ["ค่าใช้จ่ายรวม", d.incomeExpense.expense, "#6fb8ac"]]} />
            <IncomeExpense months={d.incomeExpense.months} />
          </div>
        </div>

        <DueList title="ยอดค้างรับ" label="ยอดค้างรับ" {...d.receivable} param="recv" value={p.recv ?? "12"} href="/control-company/docs/sales/tax-invoice?status=PENDING" />
        <DueList title="ยอดค้างจ่าย" label="ยอดค้างจ่าย" {...d.payable} param="payable" value={p.payable ?? "12"} href="/control-company/docs/expenses/expenses?status=PENDING" />
      </div>

      <details className="ov-check" style={{ display: "block" }}>
        <summary style={{ display: "flex", justifyContent: "space-between", width: "100%", cursor: "pointer", listStyle: "none" }}>
          <span>▸ ตรวจยอดกับ Flow และรายการรอตรวจหลักฐาน</span>
          <b className="num">{d.receivable.count + d.payable.count} รายการ</b>
        </summary>
        <div style={{ display: "flex", gap: 24, marginTop: 12 }}>
          <Link className="link" href="/control-company/docs/sales/tax-invoice?status=PENDING">ใบกำกับภาษีรอรับชำระ {d.receivable.count} รายการ · {fmt(d.receivable.total)}</Link>
          <Link className="link" href="/control-company/docs/expenses/expenses?status=PENDING">ค่าใช้จ่ายรอชำระ {d.payable.count} รายการ · {fmt(d.payable.total)}</Link>
        </div>
      </details>
    </>
  );
}

// เนื้อหาหน้าอยู่ใน <Suspense> ของหน้าเอง (Next 16: อ่าน session/ข้อมูลภายใน Suspense → เปลี่ยนหน้าได้ทันที)
export default function OverviewPage(props: Parameters<typeof OverviewPageContent>[0]) {
  return (
    <Suspense fallback={<p className="muted" style={{ padding: 24 }}>กำลังโหลด...</p>}>
      <OverviewPageContent {...props} />
    </Suspense>
  );
}
