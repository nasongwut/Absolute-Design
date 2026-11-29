import { Suspense } from "react";
import AdminLogin from "@/components/admin/Login";

export const metadata = { title: "เข้าสู่ระบบหลังบ้าน" };

// Login ใช้ useSearchParams (อ่าน ?next=) จึงต้องห่อด้วย Suspense
export default function AdminLoginPage() {
  return (
    <Suspense>
      <AdminLogin />
    </Suspense>
  );
}
