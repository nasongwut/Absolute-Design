import { adminFont as plex } from "@/components/admin/font";
import MicrosoftSettings from "@/components/admin/MicrosoftSettings";
import MicrosoftSetupGuide from "@/components/admin/MicrosoftSetupGuide";

// เชื่อมต่อ Microsoft 365 / SharePoint — ค่าทั้งหมดเก็บในฐานข้อมูล (ไม่ใช้ .env)
// สิทธิ์ตรวจที่ API: ดู = "ตั้งค่าบริษัท > ดู", บันทึก/ทดสอบ = "ตั้งค่าบริษัท > แก้ไข"
export default function MicrosoftSettingsPage() {
  return (
    <main className={`${plex.className} min-h-dvh bg-[#eef5f5] text-[#10292b]`}>
      <div className="mx-auto max-w-4xl px-5 pb-16 pt-10 md:px-8">
        <header className="mb-8">
          <h1 className="text-3xl font-semibold">เชื่อมต่อ Microsoft SharePoint</h1>
          <p className="mt-2 text-[#53696b]">
            ให้ระบบเข้าถึงคลังเอกสารบน SharePoint ของบริษัทผ่าน Microsoft Graph ค่าทั้งหมดเก็บในฐานข้อมูล
            (client secret เข้ารหัส) ไม่ต้องแก้ไฟล์ .env
          </p>
        </header>

        <section className="grid gap-6 border-t border-[#d4e3e3] py-8 md:grid-cols-[1fr_2fr] md:gap-12">
          <div>
            <h2 className="text-lg font-semibold">การเชื่อมต่อ</h2>
            <p className="mt-1 max-w-[32ch] text-sm leading-relaxed text-[#53696b]">
              กรอกข้อมูลแอปจาก Microsoft Entra กดทดสอบ เลือกคลังเอกสาร แล้วเปิดใช้งาน ระบบตรวจการเชื่อมต่ออีกครั้งก่อนบันทึก
            </p>
            <MicrosoftSetupGuide className="mt-4" />
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <MicrosoftSettings />
          </div>
        </section>
      </div>
    </main>
  );
}
