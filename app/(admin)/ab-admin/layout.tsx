import type { ReactNode } from "react";
import Sidebar from "@/components/admin/Sidebar";

export const metadata = { title: "ระบบจัดการหลังบ้าน" };

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-[#f1f4f6] md:pl-64">
      <Sidebar />
      {children}
    </div>
  );
}
