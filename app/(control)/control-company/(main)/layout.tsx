// หน้าหลักของระบบควบคุมบริษัท: หัวเว็บ + เมนูด้านซ้าย (หน้าพิมพ์ /print ไม่ใช้ layout นี้)
import AppHeader from "@/components/control/AppHeader";
import AppRail from "@/components/control/AppRail";
import LogoutButton from "@/components/control/LogoutButton";

export default function ControlLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AppHeader />
      <AppRail logout={<LogoutButton />} />
      <main className="cc-main">
        {children}
      </main>
    </>
  );
}
