"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// ถ้า API หลังบ้านตอบ 401 (session หมดอายุระหว่างใช้งาน) → พาไปหน้าเข้าสู่ระบบ แล้วกลับมาหน้าเดิมหลังล็อกอิน
// ไม่นับ /api/admin/login (รหัสผิดก็ตอบ 401)
export default function SessionWatch() {
  const router = useRouter();
  useEffect(() => {
    const original = window.fetch;
    let redirecting = false;
    window.fetch = async (...args) => {
      const res = await original(...args);
      const url = typeof args[0] === "string" ? args[0] : args[0] instanceof URL ? args[0].href : args[0].url;
      const path = new URL(url, window.location.href).pathname;
      if (res.status === 401 && path.startsWith("/api/admin/") && path !== "/api/admin/login" && !redirecting) {
        redirecting = true;
        const next = window.location.pathname + window.location.search;
        router.replace(`/admin-login?next=${encodeURIComponent(next)}`);
      }
      return res;
    };
    return () => {
      window.fetch = original;
    };
  }, [router]);
  return null;
}
