import type { Metadata } from "next";
import "./control.css";

// ระบบควบคุมบริษัท (/control-company) — root layout แยก จึงใช้ CSS ของระบบเดิมได้โดยไม่ปนกับเว็บไซต์/หลังบ้าน
export const metadata: Metadata = {
  title: { default: "Company Control", template: "%s | Company Control" },
  description: "Absolute Design and Service Co., LTD. — Company Control",
  icons: { icon: "/site/logo-mark.png" },
};

export default function ControlRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th">
      <body>{children}</body>
    </html>
  );
}
