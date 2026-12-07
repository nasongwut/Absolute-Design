"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

// ส่งสถิติการเปิดหน้าไปที่ /api/track (ไม่ใช้ cookie ไม่เก็บ IP)
// - ครั้งแรกที่โหลดหน้า: ส่ง referrer + utm_* เพื่อบอกว่ามาจากเว็บไหน
// - เปลี่ยนหน้าภายในเว็บ (ไม่โหลดใหม่): นับเป็นการเปิดหน้าในการเข้าชมเดิม
// - เคารพ Do Not Track / Global Privacy Control ของเบราว์เซอร์
export default function PageViewTracker() {
  const pathname = usePathname();
  const first = useRef(true);
  const last = useRef("");

  useEffect(() => {
    if (!pathname || last.current === pathname) return; // กันส่งซ้ำ (เช่น React strict mode)
    last.current = pathname;
    const isFirst = first.current;
    first.current = false;

    const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
    if (nav.doNotTrack === "1" || nav.globalPrivacyControl === true) return;

    let referrer = "";
    let internal = false;
    if (isFirst && document.referrer) {
      try {
        internal = new URL(document.referrer).host === location.host; // รีโหลด/ลิงก์ภายในเว็บ
        if (!internal) referrer = document.referrer;
      } catch {
        // ไม่ใช่ URL — ไม่ส่ง
      }
    }

    fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        path: pathname,
        entry: isFirst && !internal,
        referrer,
        search: isFirst ? location.search : "",
      }),
      keepalive: true,
    }).catch(() => {});
  }, [pathname]);

  return null;
}
