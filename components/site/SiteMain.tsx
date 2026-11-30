import type { ReactNode } from "react";

// <main> ของหน้าเว็บ: outline = หัวข้อมีขอบขาว (ทุกหน้ายกเว้นหน้าแรกตามต้นแบบ)
export default function SiteMain({ outline = true, children }: { outline?: boolean; children: ReactNode }) {
  return (
    <main className="min-h-[calc(100vh-20rem)] relative overflow-hidden" data-outline-headings={outline ? "true" : "false"}>
      {children}
    </main>
  );
}
