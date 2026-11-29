import { Suspense } from "react";
import ContentsManager from "@/components/admin/ContentsManager";

export const metadata = { title: "รายการเนื้อหา" };

// ContentsManager อ่านตัวกรองจาก URL (?category=<id>) จึงต้องห่อด้วย Suspense
export default function ContentsPage() {
  return (
    <Suspense>
      <ContentsManager />
    </Suspense>
  );
}
