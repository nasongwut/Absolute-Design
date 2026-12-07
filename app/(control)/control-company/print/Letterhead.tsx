export default function Letterhead({ title, number, date }: { title: string; number: string; date: string }) {
  return (
    <div className="lh">
      <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/site/control/logo.jpg" alt="" style={{ width: 70 }} />
        <div>
          <div style={{ fontWeight: 700, fontSize: 17 }}>Absolute Designand Service Co., LTD.</div>
          <div className="muted small">Company Control</div>
        </div>
      </div>
      <div style={{ textAlign: "right" }}>
        <div style={{ fontSize: 22, fontWeight: 700, color: "var(--primary-700)" }}>{title}</div>
        <div>เลขที่ {number}</div>
        <div>วันที่ {date}</div>
      </div>
    </div>
  );
}
