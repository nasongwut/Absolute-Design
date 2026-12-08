import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdmin, getAdminWith } from "@/lib/admin-auth";

// ตรวจ session + สิทธิ์ "ระบบควบคุมบริษัท > ดู" (เจ้าของระบบมีสิทธิ์เสมอ)
// วางคู่กับหน้า (ไม่ครอบ) แบบเดียวกับ AdminGuard ของหลังบ้าน — Next 16 ตรวจ instant UI ของแต่ละหน้าได้
// ข้อมูลปลอดภัยเพราะทุกหน้าตรวจสิทธิ์เองก่อนดึงข้อมูล (canViewControl ใน page.tsx)
async function ControlGuard() {
  if (!(await getAdmin())) redirect("/admin-login?next=/control-company");
  if (await getAdminWith("control", "view")) return null;
  return (
    <div role="alert" style={{ position: "fixed", inset: 0, zIndex: 1000, display: "grid", placeItems: "center", background: "var(--bg)" }}>
      <div className="card" style={{ padding: 24, maxWidth: 480 }}>
        <h2 style={{ marginTop: 0 }}>ไม่มีสิทธิ์ใช้ระบบควบคุมบริษัท</h2>
        <p className="muted">ขอให้เจ้าของระบบเปิดสิทธิ์ &quot;ระบบควบคุมบริษัท&quot; ให้ที่หลังบ้าน › ผู้ใช้งาน</p>
        <Link className="btn" href="/ab-admin">กลับหลังบ้าน</Link>
      </div>
    </div>
  );
}

export default function ControlGateLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={null}>
        <ControlGuard />
      </Suspense>
      <Suspense fallback={<p className="muted" style={{ padding: 24 }}>กำลังโหลด...</p>}>{children}</Suspense>
    </>
  );
}
