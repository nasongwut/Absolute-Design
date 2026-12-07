import { canViewControl } from "@/lib/control/session";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { getServiceReport, thDate, WARRANTY_LABEL } from "@/lib/control/queries";
import Letterhead from "../../Letterhead";


export default async function PrintService({ params }: { params: Promise<{ id: string }> }) {
  await connection(); // อ่านข้อมูลจริงทุกครั้ง (Next 16 cacheComponents)
  if (!(await canViewControl())) return null; // ไม่มีสิทธิ์ → ไม่ดึงข้อมูล (layout แสดงข้อความแจ้ง)
  const { id } = await params;
  const r = await getServiceReport(id);
  if (!r) notFound();
  return (
    <>
      <title>{r.number}</title>
      <Letterhead title="Service Report" number={r.number} date={thDate(r.date)} />
      <table className="ptable">
        <tbody>
          <tr><th>ลูกค้า</th><td>{r.customer.name}<div className="small muted">{r.customer.address}</div></td></tr>
          <tr><th>ใบเสนอราคา</th><td>{r.quotation?.number ?? "—"}</td></tr>
          <tr><th>งาน / เครื่องจักร / อะไหล่</th><td>{r.jobTitle}</td></tr>
          <tr><th>Part No.</th><td>{r.partNo ?? "—"}</td></tr>
          <tr><th>Serial No. (Part)</th><td>{r.serialNo ?? "—"}</td></tr>
          <tr><th>ปัญหา</th><td style={{ whiteSpace: "pre-wrap" }}>{r.problem ?? "—"}</td></tr>
          <tr><th>ประกัน</th><td>{WARRANTY_LABEL[r.warranty]}{r.warrantyUntil && ` ถึง ${thDate(r.warrantyUntil)}`}</td></tr>
          <tr><th>ไฟล์แนบ</th><td>{r.files.length ? r.files.map((f) => f.name).join(", ") : "—"}</td></tr>
        </tbody>
      </table>
      <div className="signs"><div>ผู้ให้บริการ</div><div>ลูกค้า</div></div>
    </>
  );
}
