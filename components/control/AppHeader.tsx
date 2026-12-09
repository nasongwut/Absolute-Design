"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import Modal from "@/components/control/actions/Modal";
import { getDataSummary } from "@/lib/control/actions/system";

type Summary = NonNullable<Awaited<ReturnType<typeof getDataSummary>>>;

export default function AppHeader() {
  const [lang, setLang] = useState<"th" | "en">("th");
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const today = new Date().toLocaleDateString("en-GB");

  const openBackup = () => {
    setOpen(true);
    setError("");
    start(async () => {
      try {
        const d = await getDataSummary();
        if (!d) setError("ไม่มีสิทธิ์ดูข้อมูลระบบควบคุมบริษัท");
        setData(d);
      } catch {
        setError("ตรวจข้อมูลไม่สำเร็จ — กรุณาลองใหม่");
      }
    });
  };

  return (
    <header className="cc-header">
      <Link href="/control-company/overview" className="cc-brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/site/control/logo.jpg" alt="" />
        <div>
          <div className="cc-brand-name">Absolute Designand Service Co., LTD.</div>
          <div className="cc-brand-sub">Company Control</div>
        </div>
      </Link>
      <div className="cc-badge">ทดลองภาพรวมใหม่ · {today}</div>
      <div className="cc-header-right">
        <button className="cc-backup" type="button" onClick={openBackup}>สำรอง / ตรวจสอบข้อมูล</button>
        <div className="cc-lang" role="group" aria-label="ภาษา">
          <button type="button" className={lang === "th" ? "on" : ""} onClick={() => setLang("th")}>ไทย</button>
          <button type="button" className={lang === "en" ? "on" : ""} onClick={() => setLang("en")} title="ยังแปลเป็นภาษาอังกฤษไม่ครบ">Eng</button>
        </div>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="สำรอง / ตรวจสอบข้อมูล" width={620}
        footer={<>
          <button className="btn" onClick={() => setOpen(false)}>ปิด</button>
          {/* ไฟล์สำรองทั้งหมด = เจ้าของระบบเท่านั้น (API ตรวจซ้ำ) */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- ดาวน์โหลดไฟล์จาก API ไม่ใช่หน้าเว็บ */}
          {data?.canExportAll && <a className="btn primary" href="/api/control-company/export/all">ดาวน์โหลดไฟล์สำรองทั้งหมด (.json)</a>}
        </>}>
        {error ? <p className="muted" role="alert">{error}</p> : pending || !data ? <p className="muted">กำลังตรวจข้อมูล...</p> : (
          <>
            <h4 style={{ margin: "0 0 8px" }}>ข้อมูลในระบบ</h4>
            <table className="mini">
              <tbody>{data.counts.map(([k, v]) => <tr key={k}><td>{k}</td><td className="r">{v.toLocaleString()} รายการ</td></tr>)}</tbody>
            </table>
            <h4 style={{ margin: "20px 0 8px" }}>รายการที่ควรตรวจ</h4>
            <table className="mini">
              <tbody>{data.checks.map(([k, v]) => (
                <tr key={k}><td>{k}</td><td className="r" style={{ color: v ? "#a07a14" : "var(--primary)" }}>{v ? `${v} รายการ` : "✓ ไม่มี"}</td></tr>
              ))}</tbody>
            </table>
            {data.canExportAll && <p className="small muted" style={{ marginTop: 14 }}>ไฟล์สำรองมีข้อมูลทุกตารางในฐานข้อมูล ไม่รวมตัวไฟล์ใน SharePoint</p>}
          </>
        )}
      </Modal>
    </header>
  );
}
