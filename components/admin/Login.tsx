"use client";

import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { IBM_Plex_Sans_Thai } from "next/font/google";

const plex = IBM_Plex_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600"],
});

export default function AdminLoginPage() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.message ?? "เข้าสู่ระบบไม่สำเร็จ กรุณาลองอีกครั้ง");
        return;
      }
      // ไปได้เฉพาะหน้าในเว็บนี้ (กันลิงก์ ?next= พาไปเว็บอื่น)
      const next = params.get("next") ?? "";
      router.push(next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/ab-admin");
      router.refresh();
    } catch {
      setError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่");
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "h-12 w-full rounded-md border border-[#c9d2d9] bg-white px-3.5 text-[#15222c] " +
    "focus-visible:border-[#1d5fbf] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/30";

  return (
    <main
      className={`${plex.className} grid min-h-dvh grid-rows-[auto_1fr] bg-[#f1f4f6] text-[#15222c] md:grid-cols-[5fr_6fr] md:grid-rows-1`}
    >
      <aside
        aria-hidden="true"
        className="flex flex-col justify-end gap-4 bg-[#0f2a3a] p-6 text-[#e8eef2] md:p-12"
      >
        <p className="m-0 text-3xl font-semibold leading-tight tracking-tight md:text-6xl md:leading-[1.2]">
          ระบบจัดการ
          <br />
          หลังบ้าน
        </p>
        <p className="m-0 hidden max-w-[28ch] leading-7 text-[#9fb2bf] md:block">
          สำหรับผู้ดูแลระบบที่ได้รับอนุญาตเท่านั้น
        </p>
      </aside>

      <section className="grid place-items-center px-5 py-8">
        <form
          onSubmit={onSubmit}
          noValidate
          className="flex w-full max-w-sm flex-col"
        >
          <h1 className="mb-2 text-3xl font-semibold">เข้าสู่ระบบผู้ดูแล</h1>
          <p className="mb-7 leading-relaxed text-[#5b6b78]">
            ใช้อีเมลและรหัสผ่านที่ได้รับจากทีมงาน
          </p>

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-md border border-[#f2b8b5] bg-[#fdecea] px-3.5 py-3 text-sm text-[#b3261e]"
            >
              {error}
            </div>
          )}

          <label htmlFor="email" className="mb-1.5 text-sm font-medium">
            อีเมล
          </label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            placeholder="admin@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className={`${inputClass} mb-4`}
          />

          <label htmlFor="password" className="mb-1.5 text-sm font-medium">
            รหัสผ่าน
          </label>
          <div className="relative mb-4">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className={`${inputClass} pr-[4.5rem]`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-pressed={showPassword}
              className="absolute right-1.5 top-1.5 h-9 rounded px-3 text-sm text-[#1d5fbf] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/30"
            >
              {showPassword ? "ซ่อน" : "แสดง"}
            </button>
          </div>

          <button
            type="submit"
            disabled={loading || !email || !password}
            className="mt-1 h-12 rounded-md bg-[#1d5fbf] font-semibold text-white hover:bg-[#174d9c] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/40 disabled:cursor-not-allowed disabled:bg-[#9fb4d3]"
          >
            {loading ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ"}
          </button>
        </form>
      </section>
    </main>
  );
}