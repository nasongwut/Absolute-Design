"use client";

import GroupManager from "@/components/admin/GroupManager";

export default function ProductCategoriesPage() {
  return (
    <GroupManager
      api="/api/admin/categories"
      countKey="productCount"
      itemsHref={(id) => `/ab-admin/products?category=${encodeURIComponent(id)}`}
      t={{ title: "จัดกลุ่มสินค้า", group: "กลุ่มสินค้า", item: "สินค้า", unit: "รายการ" }}
    />
  );
}
