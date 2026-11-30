import type { Metadata } from "next";
import "../globals.css";
import { adminFont } from "@/components/admin/font";

export const metadata: Metadata = {
  title: "ระบบจัดการหลังบ้าน",
  description: "Absolute Design and Service — ระบบจัดการหลังบ้าน",
  icons: { icon: "/site/logo-mark.png" },
};

// หลังบ้านใช้โทนสีและฟอนต์เดียวกับหน้าเว็บไซต์ (teal #008080 + เหลือง #FFD866, Prompt)
export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" className="h-full antialiased">
      <body className={`${adminFont.className} min-h-full flex flex-col bg-[#eef5f5] text-[#10292b] selection:bg-[#008080] selection:text-white`}>
        {children}
      </body>
    </html>
  );
}
