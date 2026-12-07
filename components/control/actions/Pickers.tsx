"use client";
import { useEffect, useRef, useState } from "react";

const TH_MONTH = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
const TH_SHORT = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const DOW = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];
const pad = (n: number) => String(n).padStart(2, "0");
const toIso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const parse = (v?: string | null) => {
  const m = v && /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return m ? { y: +m[1], m: +m[2] - 1, d: +m[3] } : null;
};
/** 29 พ.ย. 2569 */
export const thLabel = (v?: string | null) => {
  const p = parse(v);
  return p ? `${p.d} ${TH_SHORT[p.m]} ${p.y + 543}` : "";
};

/** popup ปฏิทิน: วางแบบ fixed ตามตำแหน่งปุ่ม (ไม่ถูกตัดในกล่องที่เลื่อนได้) เปิดขึ้นบนถ้าด้านล่างไม่พอ */
function usePopup() {
  const [open, setOpenState] = useState(false);
  const [pos, setPos] = useState<React.CSSProperties>({});
  const ref = useRef<HTMLDivElement>(null);
  const place = () => {
    if (!ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const h = 360, w = 300;
    const up = window.innerHeight - r.bottom < h && r.top > h;
    const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
    setPos({ position: "fixed", left, ...(up ? { bottom: window.innerHeight - r.top + 6, top: "auto" } : { top: r.bottom + 6 }) });
  };
  const setOpen = (v: boolean) => { if (v) place(); setOpenState(v); };
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpenState(false);
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpenState(false); } };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc, true);
    window.addEventListener("scroll", place, true); // เลื่อนหน้า/กล่อง = ปฏิทินตามช่องไป
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc, true);
      window.removeEventListener("scroll", place, true); window.removeEventListener("resize", place);
    };
  }, [open]);
  return { open, setOpen, ref, pos };
}

/** เลือกวันที่ด้วยการคลิกปฏิทิน (แสดงเดือนไทย / ปี พ.ศ.) — ส่งค่า yyyy-mm-dd ผ่าน hidden input */
export function DatePicker({
  name, value, defaultValue, onChange, id, placeholder = "เลือกวันที่", className = "input", style, clearable = true,
}: {
  name?: string; value?: string; defaultValue?: string | null; onChange?: (v: string) => void; id?: string;
  placeholder?: string; className?: string; style?: React.CSSProperties; clearable?: boolean;
}) {
  const [inner, setInner] = useState(defaultValue ?? "");
  const v = value ?? inner;
  const set = (nv: string) => { setInner(nv); onChange?.(nv); };
  const today = new Date();
  const cur = parse(v);
  const [view, setView] = useState({ y: cur?.y ?? today.getFullYear(), m: cur?.m ?? today.getMonth() });
  const { open, setOpen, ref, pos } = usePopup();

  const first = new Date(view.y, view.m, 1).getDay();
  const days = new Date(view.y, view.m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const move = (dm: number) => setView(({ y, m }) => { const d = new Date(y, m + dm, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const isToday = (d: number) => d === today.getDate() && view.m === today.getMonth() && view.y === today.getFullYear();

  return (
    <div className="picker" ref={ref}>
      {name && <input type="hidden" name={name} value={v} />}
      <button type="button" id={id} className={`${className} picker-btn`} style={style} aria-haspopup="dialog" aria-expanded={open}
        onClick={() => { if (cur) setView({ y: cur.y, m: cur.m }); setOpen(!open); }}>
        <span className={v ? "" : "ph"}>{v ? thLabel(v) : placeholder}</span>
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth={1.6} aria-hidden><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
      </button>
      {open && (
        <div className="cal" role="dialog" aria-label="เลือกวันที่" style={pos}>
          <div className="cal-head">
            <button type="button" onClick={() => move(-12)} aria-label="ปีก่อน">«</button>
            <button type="button" onClick={() => move(-1)} aria-label="เดือนก่อน">‹</button>
            <b>{TH_MONTH[view.m]} {view.y + 543}</b>
            <button type="button" onClick={() => move(1)} aria-label="เดือนถัดไป">›</button>
            <button type="button" onClick={() => move(12)} aria-label="ปีถัดไป">»</button>
          </div>
          <div className="cal-grid">
            {DOW.map((d) => <span key={d} className="dow">{d}</span>)}
            {cells.map((d, i) => d == null ? <span key={`e${i}`} /> : (
              <button type="button" key={d}
                className={`${cur && cur.y === view.y && cur.m === view.m && cur.d === d ? "on" : ""} ${isToday(d) ? "today" : ""}`}
                onClick={() => { set(toIso(view.y, view.m, d)); setOpen(false); }}>{d}</button>
            ))}
          </div>
          <div className="cal-foot">
            <button type="button" onClick={() => { set(toIso(today.getFullYear(), today.getMonth(), today.getDate())); setOpen(false); }}>วันนี้</button>
            {clearable && <button type="button" onClick={() => { set(""); setOpen(false); }}>ล้าง</button>}
          </div>
        </div>
      )}
    </div>
  );
}

/** เลือกช่วงวันที่ของเดือน (เช่น รอบวางบิล 28-30) ด้วยการคลิก — คลิกวันเริ่ม แล้วคลิกวันสิ้นสุด */
export function DayRangePicker({ name, defaultValue, id }: { name: string; defaultValue?: string | null; id?: string }) {
  const parseR = (s?: string | null) => {
    const m = s && /^(\d{1,2})(?:\s*-\s*(\d{1,2}))?$/.exec(s.trim());
    return m ? { a: +m[1], b: m[2] ? +m[2] : +m[1] } : null;
  };
  const [r, setR] = useState(parseR(defaultValue));
  const [picking, setPicking] = useState<number | null>(null);
  const { open, setOpen, ref, pos } = usePopup();
  const value = r ? (r.a === r.b ? String(r.a) : `${r.a}-${r.b}`) : (defaultValue && !parseR(defaultValue) ? defaultValue : "");
  const inRange = (d: number) => {
    if (picking != null) return d === picking;
    if (!r) return false;
    return r.a <= r.b ? d >= r.a && d <= r.b : d >= r.a || d <= r.b; // ข้ามสิ้นเดือน เช่น 28-5
  };
  const click = (d: number) => {
    if (picking == null) { setPicking(d); return; }
    setR({ a: picking, b: d }); setPicking(null); setOpen(false);
  };
  return (
    <div className="picker" ref={ref}>
      <input type="hidden" name={name} value={value} />
      <button type="button" id={id} className="input picker-btn" aria-haspopup="dialog" aria-expanded={open} onClick={() => { setPicking(null); setOpen(!open); }}>
        <span className={value ? "" : "ph"}>{value ? `วันที่ ${value.replace("-", " – ")} ของทุกเดือน` : "คลิกเลือกวัน"}</span>
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth={1.6} aria-hidden><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
      </button>
      {open && (
        <div className="cal" role="dialog" aria-label="เลือกช่วงวัน" style={pos}>
          <div className="cal-head"><b>{picking == null ? "คลิกวันเริ่มต้น" : `เริ่มวันที่ ${picking} — คลิกวันสิ้นสุด`}</b></div>
          <div className="cal-grid">
            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
              <button type="button" key={d} className={inRange(d) ? "on" : ""} onClick={() => click(d)}>{d}</button>
            ))}
          </div>
          <div className="cal-foot">
            <span className="small muted">คลิกวันเดียวกันสองครั้ง = วันเดียว</span>
            <button type="button" onClick={() => { setR(null); setPicking(null); setOpen(false); }}>ล้าง</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** อัปโหลดโลโก้: ย่อขนาด + (เลือกได้) ทำพื้นหลังสีขาว แล้วเก็บเป็น data URL */
export function LogoInput({ name, defaultValue, id }: { name: string; defaultValue?: string | null; id?: string }) {
  const [src, setSrc] = useState(defaultValue ?? "");
  const [white, setWhite] = useState(true);
  const [raw, setRaw] = useState<string | null>(null);
  const [err, setErr] = useState("");

  const render = (dataUrl: string, flatten: boolean) => new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const max = 320, s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      const ctx = c.getContext("2d")!;
      if (flatten) { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); }
      ctx.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL(flatten ? "image/jpeg" : "image/png", 0.9));
    };
    img.onerror = () => reject(new Error("อ่านรูปไม่ได้"));
    img.src = dataUrl;
  });

  const onFile = (f?: File) => {
    setErr("");
    if (!f) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) return setErr("รองรับเฉพาะ PNG, JPG, WebP");
    if (f.size > 5 * 1024 * 1024) return setErr("ไฟล์ใหญ่เกิน 5MB");
    const fr = new FileReader();
    fr.onload = async () => { const d = String(fr.result); setRaw(d); setSrc(await render(d, white)); };
    fr.readAsDataURL(f);
  };

  return (
    <div className="logo-in">
      <input type="hidden" name={name} value={src} />
      <input id={id} type="file" className="input" accept="image/png,image/jpeg,image/webp" style={{ paddingTop: 10 }} onChange={(e) => onFile(e.target.files?.[0])} />
      <div className="logo-preview">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src ? <img src={src} alt="ตัวอย่างโลโก้ลูกค้า" /> : <span className="muted small">ยังไม่มีโลโก้</span>}
      </div>
      <button type="button" className="btn sm" style={{ width: "100%" }} disabled={!src} onClick={() => { setSrc(""); setRaw(null); }}>ลบรูป / Remove logo</button>
      <label className="mcheck" style={{ marginTop: 8 }}>
        <input type="checkbox" checked={white} onChange={async (e) => { setWhite(e.target.checked); if (raw) setSrc(await render(raw, e.target.checked)); }} /> ปรับพื้นหลังเป็นสีขาว
      </label>
      <small className="muted">PNG, JPG, WebP · ปรับขนาดและพื้นสีเรียบอัตโนมัติ · ตรวจตัวอย่างก่อนบันทึก</small>
      {err && <div className="merror">{err}</div>}
    </div>
  );
}
