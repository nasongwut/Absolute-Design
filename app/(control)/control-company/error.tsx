"use client"; // error boundary ต้องเป็น Client Component

import { useEffect } from "react";

// ตาข่ายกันตก: error ที่ไม่ได้จัดการ (หน้า / server action) แสดงข้อความภาษาไทยแทนหน้า "Application error"
// ไม่แสดงข้อความ error ดิบ (production ส่งมาแค่ digest อยู่แล้ว) — แสดงรหัสอ้างอิงให้ผู้ดูแลค้นใน log ฝั่งเซิร์ฟเวอร์
export default function ControlError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div role="alert" style={{ display: "grid", placeItems: "center", padding: "64px 16px" }}>
      <div className="card" style={{ padding: 24, maxWidth: 520 }}>
        <h2 style={{ marginTop: 0 }}>เกิดข้อผิดพลาด</h2>
        <p className="muted" style={{ lineHeight: 1.7 }}>
          ทำรายการไม่สำเร็จ หรือคุณอาจไม่มีสิทธิ์ทำรายการนี้ — ลองใหม่อีกครั้ง ถ้ายังไม่ได้ให้แจ้งผู้ดูแลระบบ
          {digest && <><br />รหัสอ้างอิง {digest}</>}
        </p>
        <div style={{ display: "flex", gap: 10 }}>
          <button type="button" className="btn primary" onClick={() => retry()}>ลองใหม่</button>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- โหลดหน้าใหม่ทั้งหมด (ล้างสถานะที่ผิดพลาด) */}
          <a className="btn" href="/control-company/overview">กลับหน้าภาพรวม</a>
        </div>
      </div>
    </div>
  );
}
