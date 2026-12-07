"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

// ออกจากระบบ = ออกจากระบบหลังบ้าน (ใช้ session เดียวกัน)
export default function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function logout() {
    setBusy(true);
    try {
      await fetch("/api/admin/logout", { method: "POST" });
    } finally {
      router.push("/admin-login?next=/control-company");
      router.refresh();
    }
  }
  return (
    <button type="button" aria-label="ออกจากระบบ" onClick={logout} disabled={busy}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" />
      </svg>
      <span className="tip">ออกจากระบบ</span>
    </button>
  );
}
