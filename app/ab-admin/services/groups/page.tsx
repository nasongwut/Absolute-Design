"use client";

import GroupManager from "@/components/admin/GroupManager";

export default function ServiceGroupsPage() {
  return (
    <GroupManager
      api="/api/admin/service-groups"
      countKey="serviceCount"
      itemsHref={(id) => `/ab-admin/services?group=${encodeURIComponent(id)}`}
      t={{ title: "กลุ่มการให้บริการ", group: "กลุ่มการให้บริการ", item: "บริการ", unit: "รายการ" }}
    />
  );
}
