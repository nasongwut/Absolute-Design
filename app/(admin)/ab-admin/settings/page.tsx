import { redirect } from "next/navigation";

// เมนู "ตั้งค่าระบบ" → แท็บแรก (ข้อมูลบริษัท)
export default function SettingsPage() {
  redirect("/ab-admin/settings/company");
}
