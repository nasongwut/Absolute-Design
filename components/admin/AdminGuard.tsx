import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/admin-auth";

// ตรวจ session กับฐานข้อมูลจริงทุกครั้งที่เปิดหน้าหลังบ้าน
// (proxy.ts ดูแค่ว่ามี cookie ไหม — cookie ที่ session หมดอายุแล้วจะผ่าน proxy มาได้ แต่ API ตอบ 401)
// session หมดอายุ/ถูกระงับ → กลับไปหน้าเข้าสู่ระบบ
export default async function AdminGuard() {
  if (!(await getAdmin())) redirect("/admin-login");
  return null;
}
