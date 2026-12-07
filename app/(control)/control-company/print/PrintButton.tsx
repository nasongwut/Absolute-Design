"use client";
import { useEffect } from "react";
import { useSearchParams } from "next/navigation";

export default function PrintButton() {
  const preview = useSearchParams().get("preview") === "1";
  useEffect(() => { if (preview) return; const t = setTimeout(() => window.print(), 400); return () => clearTimeout(t); }, [preview]);
  return (
    <>
      <button className="btn primary" onClick={() => window.print()}>พิมพ์ / บันทึก PDF</button>
      <button className="btn" onClick={() => window.close()}>ปิด</button>
    </>
  );
}
