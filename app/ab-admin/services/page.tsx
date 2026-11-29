import { Suspense } from "react";
import ServicesManager from "@/components/admin/ServicesManager";

export const metadata = { title: "รายการบริการ" };

// ServicesManager อ่านตัวกรองจาก URL (?group=<id>) จึงต้องห่อด้วย Suspense
export default function ServicesPage() {
  return (
    <Suspense>
      <ServicesManager />
    </Suspense>
  );
}
