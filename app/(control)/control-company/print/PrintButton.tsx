"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

type Saved = { state: "idle" | "saving" | "ok" | "error"; text?: string; url?: string | null };

export default function PrintButton() {
  const preview = useSearchParams().get("preview") === "1";
  // /control-company/print/<kind>/<id> → บันทึก PDF ลง SharePoint / OneDrive ทุกครั้งที่สั่งพิมพ์ (ทุกเอกสารที่มีหน้าพิมพ์)
  const m = usePathname().match(/\/control-company\/print\/([^/]+)\/([^/]+)/);
  const kind = m?.[1];
  const id = m?.[2];
  const [saved, setSaved] = useState<Saved>({ state: "idle" });
  const busy = useRef(false);

  const archive = useCallback(() => {
    if (!kind || !id || busy.current || navigator.webdriver) return; // webdriver = Chrome ฝั่งเซิร์ฟเวอร์ที่กำลังสร้าง PDF
    busy.current = true;
    setSaved({ state: "saving", text: "กำลังบันทึก PDF..." });
    fetch("/api/control-company/print-pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, id }),
    })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        // ไม่มีสิทธิ์ "เพิ่ม" → ยังพิมพ์ได้ แต่ไม่บันทึก PDF ลงคลังเอกสาร
        if (r.status === 403) return setSaved({ state: "idle" });
        if (!r.ok || !d.ok) throw new Error(d.message || "บันทึก PDF ไม่สำเร็จ");
        if (d.skipped) return setSaved({ state: "idle" }); // ปิดการบันทึกอัตโนมัติไว้ในตั้งค่า
        setSaved({ state: "ok", text: `บันทึกลง ${d.place ?? "SharePoint"} แล้ว: ${d.folder}/${d.name}`, url: d.webUrl });
      })
      .catch((e: Error) => setSaved({ state: "error", text: e.message }))
      .finally(() => {
        busy.current = false;
      });
  }, [kind, id]);

  useEffect(() => {
    if (preview) return;
    const t = setTimeout(() => {
      archive();
      window.print();
    }, 400);
    return () => clearTimeout(t);
  }, [preview, archive]);

  const color = saved.state === "ok" ? "#1b6e3c" : saved.state === "error" ? "#b3261e" : "#53696b";
  return (
    <>
      <button className="btn primary" onClick={() => { archive(); window.print(); }}>พิมพ์ / บันทึก PDF</button>
      <button className="btn" onClick={() => window.close()}>ปิด</button>
      {saved.state !== "idle" && (
        <span role="status" style={{ alignSelf: "center", fontSize: 13, color, maxWidth: 520 }}>
          {saved.text}
          {saved.url && (
            <>
              {" · "}
              <a href={saved.url} target="_blank" rel="noreferrer" style={{ color, textDecoration: "underline" }}>เปิดไฟล์</a>
            </>
          )}
          {saved.state === "error" && (
            <>
              {" · "}
              <button type="button" onClick={archive} style={{ color, textDecoration: "underline", background: "none", border: 0, padding: 0, cursor: "pointer", font: "inherit" }}>
                ลองใหม่
              </button>
            </>
          )}
        </span>
      )}
    </>
  );
}
