import { Suspense, type ReactNode } from "react";
import Sidebar from "@/components/admin/Sidebar";
import AdminGuard from "@/components/admin/AdminGuard";
import SessionWatch from "@/components/admin/SessionWatch";

export const metadata = { title: "ระบบจัดการหลังบ้าน" };

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-[#eef5f5] md:pl-64">
      {/* ตรวจ session จริง (อ่าน cookie → ต้องอยู่ใน Suspense) */}
      <Suspense fallback={null}>
        <AdminGuard />
      </Suspense>
      <SessionWatch />
      <Sidebar />
      {children}
    </div>
  );
}
