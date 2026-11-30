"use client";

import GroupManager from "@/components/admin/GroupManager";

export default function ContentCategoriesPage() {
  return (
    <GroupManager
      api="/api/admin/content-categories"
      countKey="contentCount"
      itemsHref={(id) => `/ab-admin/contents?category=${encodeURIComponent(id)}`}
      t={{ title: "จัดกลุ่มเนื้อหา", group: "กลุ่มเนื้อหา", item: "เนื้อหา", unit: "เรื่อง" }}
    />
  );
}
