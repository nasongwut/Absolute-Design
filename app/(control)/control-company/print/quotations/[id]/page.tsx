import { Suspense } from "react";
import { canViewControl } from "@/lib/control/session";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/control/db";
import { num, thDate } from "@/lib/control/queries";
import { fmt } from "@/components/control/ui";
import Letterhead from "../../Letterhead";


async function PrintQuotationContent({ params }: { params: Promise<{ id: string }> }) {
  await connection(); // อ่านข้อมูลจริงทุกครั้ง (Next 16 cacheComponents)
  if (!(await canViewControl())) return null; // ไม่มีสิทธิ์ → ไม่ดึงข้อมูล (layout แสดงข้อความแจ้ง)
  const { id } = await params;
  const q = await prisma.quotation.findUnique({ where: { id }, include: { customer: true, items: { orderBy: { lineNo: "asc" } } } });
  if (!q) notFound();
  return (
    <>
      <title>{q.number}</title>
      <Letterhead title="ใบเสนอราคา / Quotation" number={q.number} date={thDate(q.date)} />
      <div className="pbox">
        <div><b>ลูกค้า</b> {q.customer?.name ?? "—"}</div>
        <div className="small">{q.customer?.address}</div>
        <div className="small">เลขผู้เสียภาษี {q.customer?.taxId ?? "—"}</div>
        <div className="small" style={{ marginTop: 6 }}>Validity: {q.validity ?? "—"} · Payment: {q.paymentTerm ?? "—"}</div>
      </div>
      <table className="ptable items">
        <thead><tr><th style={{ width: 40 }}>#</th><th>รายละเอียด</th><th className="r">จำนวน</th><th>หน่วย</th><th className="r">ราคา/หน่วย</th><th className="r">จำนวนเงิน</th></tr></thead>
        <tbody>
          {q.items.map((i) => (
            <tr key={i.id}>
              <td>{i.lineNo}</td>
              <td style={{ whiteSpace: "pre-wrap" }} dangerouslySetInnerHTML={{ __html: i.detail.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/__(.+?)__/g, "<u>$1</u>") }} />
              <td className="r">{num(i.qty)}</td><td>{i.unit ?? ""}</td><td className="r">{fmt(num(i.unitPrice))}</td><td className="r">{fmt(num(i.amount))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table className="ptable totals">
        <tbody>
          <tr><th>ยอดก่อนส่วนลด</th><td className="r">{fmt(num(q.subtotal))}</td></tr>
          {num(q.discount) > 0 && <tr><th>ส่วนลด</th><td className="r">-{fmt(num(q.discount))}</td></tr>}
          <tr><th>รวมก่อน VAT</th><td className="r">{fmt(num(q.beforeVat))}</td></tr>
          <tr><th>VAT 7%</th><td className="r">{fmt(num(q.vat))}</td></tr>
          <tr><th>รวมทั้งสิ้น</th><td className="r"><b>{fmt(num(q.total))}</b></td></tr>
          {num(q.wht) > 0 && <tr><th>หัก ณ ที่จ่าย {num(q.whtRate)}%</th><td className="r">-{fmt(num(q.wht))}</td></tr>}
          {num(q.wht) > 0 && <tr><th>ยอดรับสุทธิ</th><td className="r"><b>{fmt(num(q.net))}</b></td></tr>}
        </tbody>
      </table>
      <div className="signs"><div>ผู้เสนอราคา</div><div>ผู้อนุมัติ</div></div>
    </>
  );
}

// เนื้อหาหน้าอยู่ใน <Suspense> ของหน้าเอง (Next 16: อ่าน session/ข้อมูลภายใน Suspense → เปลี่ยนหน้าได้ทันที)
export default function PrintQuotation(props: Parameters<typeof PrintQuotationContent>[0]) {
  return (
    <Suspense fallback={<p className="muted" style={{ padding: 24 }}>กำลังโหลด...</p>}>
      <PrintQuotationContent {...props} />
    </Suspense>
  );
}
