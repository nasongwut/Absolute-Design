import { Suspense } from "react";
import { controlPerms } from "@/lib/control/session";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import DocTable from "@/components/control/docs/DocTable";
import { listDocuments, supplierOptions, jobSelectOptions } from "@/lib/control/queries";
import { documentFields, DOC_STATUS_OPTIONS } from "@/lib/control/forms";
import { saveDocument, setDocumentStatus, deleteDocument, duplicateDocument, issueReceipt } from "@/lib/control/actions/documents";
import { EXPENSES, KIND } from "../../nav";


type SP = { q?: string; page?: string; status?: string; source?: string; from?: string; to?: string };

async function PageContent({ params, searchParams }: { params: Promise<{ type: string }>; searchParams: Promise<SP> }) {
  await connection(); // อ่านข้อมูลจริงทุกครั้ง (Next 16 cacheComponents)
  const can = await controlPerms();
  if (!can.view) return null; // ไม่มีสิทธิ์ → ไม่ดึงข้อมูล (layout แสดงข้อความแจ้ง)
  const [{ type }, sp] = await Promise.all([params, searchParams]);
  // Object.hasOwn: กัน type อย่าง "constructor" / "__proto__" ที่ไปเจอค่าใน prototype
  if (!Object.hasOwn(EXPENSES, type) || !Object.hasOwn(KIND, type)) notFound();
  const title = EXPENSES[type as keyof typeof EXPENSES];
  const kind = KIND[type];
  const [{ rows, total, page, pages, sum }, parties, jobs] = await Promise.all([listDocuments(kind, sp), supplierOptions(), jobSelectOptions()]);
  return (
    <DocTable title={title} crumb="ค่าใช้จ่าย" kind={kind} partyLabel="ชื่อผู้จำหน่าย / โปรเจ็ค" dueLabel={type === "expenses" ? "หมวดหมู่" : "ครบกำหนด"} rows={rows} statuses={DOC_STATUS_OPTIONS.expenses}
      count={total} page={page} pages={pages} sum={sum} query={sp}
      fields={documentFields("expenses", kind, parties, jobs)} save={saveDocument.bind(null, kind)}
      setStatus={setDocumentStatus} remove={deleteDocument} duplicate={duplicateDocument}
      can={{ create: can.create, edit: can.edit, delete: can.delete }}
      extraMenu={(r) => kind === "TAX_INVOICE" && r.status !== "RECEIPT_ISSUED" && r.status !== "PAID" && r.status !== "CANCELLED"
        ? [{ label: "ออกใบเสร็จรับเงิน", run: issueReceipt.bind(null, r.id), confirm: `ออกใบเสร็จรับเงินสำหรับ ${r.no}?` }] : []} />
  );
}

// เนื้อหาหน้าอยู่ใน <Suspense> ของหน้าเอง (Next 16: อ่าน session/ข้อมูลภายใน Suspense → เปลี่ยนหน้าได้ทันที)
export default function Page(props: Parameters<typeof PageContent>[0]) {
  return (
    <Suspense fallback={<p className="muted" style={{ padding: 24 }}>กำลังโหลด...</p>}>
      <PageContent {...props} />
    </Suspense>
  );
}
