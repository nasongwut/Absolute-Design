import { canViewControl } from "@/lib/control/session";
import { connection } from "next/server";
import { PageHead } from "@/components/control/ui";
import { customerOptions, nextQuotationSeq, getQuotationForEdit } from "@/lib/control/queries";
import QuotationForm from "./QuotationForm";

export const metadata = { title: "ใบเสนอราคา" };

export default async function QuotationPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  await connection(); // อ่านข้อมูลจริงทุกครั้ง (Next 16 cacheComponents)
  if (!(await canViewControl())) return null; // ไม่มีสิทธิ์ → ไม่ดึงข้อมูล (layout แสดงข้อความแจ้ง)
  const { id } = await searchParams;
  const now = new Date();
  const [customers, nextSeq, edit] = await Promise.all([
    customerOptions(), nextQuotationSeq(now.getFullYear() + 543, now.getMonth() + 1), id ? getQuotationForEdit(id) : null,
  ]);
  return (
    <>
      <PageHead title={edit ? `ใบเสนอราคา · ${edit.number}` : "ใบเสนอราคา"} />
      {/* key: เปลี่ยนใบที่แก้ไข = รีเซ็ตฟอร์ม */}
      <QuotationForm key={edit?.id ?? "new"} customers={customers} nextSeq={nextSeq} edit={edit} />
    </>
  );
}
