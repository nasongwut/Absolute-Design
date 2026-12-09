import { Suspense } from "react";
import { controlPerms } from "@/lib/control/session";
import { connection } from "next/server";
import { PageHead } from "@/components/control/ui";
import { customerOptions, nextQuotationSeq, getQuotationForEdit } from "@/lib/control/queries";
import QuotationForm from "./QuotationForm";

export const metadata = { title: "ใบเสนอราคา" };

async function QuotationPageContent({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  await connection(); // อ่านข้อมูลจริงทุกครั้ง (Next 16 cacheComponents)
  const can = await controlPerms();
  if (!can.view) return null; // ไม่มีสิทธิ์ → ไม่ดึงข้อมูล (layout แสดงข้อความแจ้ง)
  const { id } = await searchParams;
  const now = new Date();
  const [customers, nextSeq, edit] = await Promise.all([
    customerOptions(), nextQuotationSeq(now.getFullYear() + 543, now.getMonth() + 1), id ? getQuotationForEdit(id) : null,
  ]);
  return (
    <>
      <PageHead title={edit ? `ใบเสนอราคา · ${edit.number}` : "ใบเสนอราคา"} />
      {/* key: เปลี่ยนใบที่แก้ไข = รีเซ็ตฟอร์ม */}
      <QuotationForm key={edit?.id ?? "new"} customers={customers} nextSeq={nextSeq} edit={edit} can={{ create: can.create, edit: can.edit }} />
    </>
  );
}

// เนื้อหาหน้าอยู่ใน <Suspense> ของหน้าเอง (Next 16: อ่าน session/ข้อมูลภายใน Suspense → เปลี่ยนหน้าได้ทันที)
export default function QuotationPage(props: Parameters<typeof QuotationPageContent>[0]) {
  return (
    <Suspense fallback={<p className="muted" style={{ padding: 24 }}>กำลังโหลด...</p>}>
      <QuotationPageContent {...props} />
    </Suspense>
  );
}
