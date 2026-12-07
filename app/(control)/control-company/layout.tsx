import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdmin, getAdminWith } from "@/lib/admin-auth";

// ต้อง login หลังบ้าน + มีสิทธิ์ "ระบบควบคุมบริษัท > ดู" (เจ้าของระบบมีสิทธิ์เสมอ)
async function Gate({ children }: { children: React.ReactNode }) {
  if (!(await getAdmin())) redirect("/admin-login?next=/control-company");
  if (!(await getAdminWith("control", "view")))
    return (
      <div className="card" style={{ padding: 24 }}>
        <h2 style={{ marginTop: 0 }}>ไม่มีสิทธิ์ใช้ระบบควบคุมบริษัท</h2>
        <p className="muted">ขอให้เจ้าของระบบเปิดสิทธิ์ &quot;ระบบควบคุมบริษัท&quot; ให้ที่หลังบ้าน › ผู้ใช้งาน</p>
        <Link className="btn" href="/ab-admin">กลับหลังบ้าน</Link>
      </div>
    );
  return <>{children}</>;
}

// ครอบทุกหน้าใต้ /control-company (รวมหน้าพิมพ์) ด้วยการตรวจสิทธิ์
export default function ControlGateLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<p className="muted" style={{ padding: 24 }}>กำลังโหลด...</p>}>
      <Gate>{children}</Gate>
    </Suspense>
  );
}
