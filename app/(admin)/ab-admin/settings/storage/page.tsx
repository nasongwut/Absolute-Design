import { adminFont as plex } from "@/components/admin/font";
import SettingsTabs from "@/components/admin/SettingsTabs";
import StorageSettings from "@/components/admin/StorageSettings";

// ตั้งค่าระบบ › ตั้งค่าการจัดเก็บข้อมูล: Root path + path ย่อยของเอกสารแต่ละประเภท
// สิทธิ์ตรวจที่ API (/api/admin/microsoft/storage): ดู = "ตั้งค่าบริษัท > ดู", บันทึก = "ตั้งค่าบริษัท > แก้ไข"
export default function StorageSettingsPage() {
  return (
    <main className={`${plex.className} min-h-dvh bg-[#eef5f5] text-[#10292b]`}>
      <div className="mx-auto max-w-4xl px-5 pb-16 pt-10 md:px-8">
        <header className="mb-8">
          <h1 className="text-3xl font-semibold">ตั้งค่าระบบ</h1>
          <p className="mt-2 text-[#53696b]">
            กำหนดว่าไฟล์เอกสารแต่ละประเภทเก็บไว้ที่โฟลเดอร์ไหนใน SharePoint / OneDrive ที่เชื่อมต่อไว้
          </p>
        </header>
        <SettingsTabs />
        <StorageSettings />
      </div>
    </main>
  );
}
