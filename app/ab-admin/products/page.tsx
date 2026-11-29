import { Suspense } from "react";
import ProductsManager from "@/components/admin/ProductsManager";

export const metadata = { title: "รายการสินค้า" };

// ProductsManager อ่านตัวกรองจาก URL (?stock=low, ?category=<id>) จึงต้องห่อด้วย Suspense
export default function ProductsPage() {
  return (
    <Suspense>
      <ProductsManager />
    </Suspense>
  );
}
