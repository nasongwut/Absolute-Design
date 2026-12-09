import { Suspense } from "react";
import { controlPerms } from "@/lib/control/session";
import { connection } from "next/server";
import { listCustomers } from "@/lib/control/queries";
import { PageHead, SearchBox } from "@/components/control/ui";
import FormModal from "@/components/control/actions/FormModal";
import { customerFields } from "@/lib/control/forms";
import { saveCustomer, deleteCustomer, togglePinCustomer, nextCustomerCode } from "@/lib/control/actions/customers";
import { getCustomerDetail } from "@/lib/control/actions/customer-detail";
import CustomersTable from "./CustomersTable";

export const metadata = { title: "ลูกค้า" };

async function CustomersPageContent({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await connection(); // อ่านข้อมูลจริงทุกครั้ง (Next 16 cacheComponents)
  const can = await controlPerms();
  if (!can.view) return null; // ไม่มีสิทธิ์ → ไม่ดึงข้อมูล (layout แสดงข้อความแจ้ง)
  const { q } = await searchParams;
  // รหัสลูกค้าถัดไปใช้เฉพาะฟอร์ม "เพิ่มข้อมูล" → คำนวณเมื่อมีสิทธิ์เพิ่มเท่านั้น (ผู้มีสิทธิ์ดูอย่างเดียวยังเปิดหน้านี้ได้)
  const [customers, nextCode] = await Promise.all([
    listCustomers(q),
    can.create ? nextCustomerCode() : "",
  ]);
  return (
    <>
      <PageHead title="ลูกค้า" />
      <div className="btn-row">
        {can.create && <FormModal trigger="เพิ่มข้อมูล" triggerClass="btn primary" title="ลูกค้า · เพิ่มข้อมูล" fields={customerFields} action={saveCustomer} initial={{ code: nextCode }} />}
        <span className="muted" style={{ alignSelf: "center" }}>
          {can.edit ? "คลิกแถวลูกค้าเพื่อเปิดดูรายละเอียด แล้วกด “แก้ไขข้อมูล” ในกล่อง" : "คลิกแถวลูกค้าเพื่อเปิดดูรายละเอียด"}
        </span>
      </div>
      <div className="card" style={{ padding: 24, borderRadius: 18 }}>
        <div className="toolbar" style={{ marginBottom: 16 }}>
          <SearchBox q={q} placeholder="ค้นหาชื่อ รหัส หรือรายละเอียด" />
          <span style={{ color: "var(--text-2)", marginLeft: 8 }}>{customers.length} รายการ</span>
        </div>
        <CustomersTable
          customers={customers.map((c) => ({
            id: c.id, code: c.code, name: c.name, branch: c.branch, taxId: c.taxId, address: c.address, postalCode: c.postalCode,
            creditDays: c.creditDays, billingCycle: c.billingCycle, chequeCycle: c.chequeCycle, whtRate: c.whtRate,
            contactName: c.contactName, phone: c.phone, email: c.email, note: c.note, logoUrl: c.logoUrl, pinned: c.pinned,
          }))}
          fields={customerFields}
          save={saveCustomer} remove={deleteCustomer} togglePin={togglePinCustomer} loadDetail={getCustomerDetail}
          can={{ edit: can.edit, delete: can.delete }}
        />
      </div>
    </>
  );
}

// เนื้อหาหน้าอยู่ใน <Suspense> ของหน้าเอง (Next 16: อ่าน session/ข้อมูลภายใน Suspense → เปลี่ยนหน้าได้ทันที)
export default function CustomersPage(props: Parameters<typeof CustomersPageContent>[0]) {
  return (
    <Suspense fallback={<p className="muted" style={{ padding: 24 }}>กำลังโหลด...</p>}>
      <CustomersPageContent {...props} />
    </Suspense>
  );
}
