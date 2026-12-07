import { fmt } from "@/components/control/ui";

// กราฟหน้าภาพรวม — ต้นทางใช้ recharts · ที่นี่วาดด้วย SVG/CSS (ไม่เพิ่ม dependency) props และสีเหมือนเดิม
// ชี้เมาส์ที่กราฟเพื่อดูตัวเลข (title)

// โทนสีตามต้นแบบ (เข้ม → อ่อน)
export const TEALS = ["#008b91", "#047880", "#06646b", "#085a5f", "#0a4a4f", "#0e3d42", "#2eaaa8", "#5cbcb8", "#8ccfcb", "#b7dfdc"];
const OTHER = "#e2e8e8";
const AXIS = "#5d6c72";
const GRID = "#e8eeee";
const yTick = (v: number) => Math.round(v).toLocaleString("en-US");

/** ค่าสูงสุดของแกน Y แบบปัดให้อ่านง่าย + เส้นแบ่ง 4 ช่อง */
function scale(max: number) {
  if (max <= 0) return { top: 1, ticks: [0, 1] };
  const step0 = max / 4;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? 10 * mag;
  const top = step * Math.ceil(max / step);
  return { top, ticks: Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step) };
}

export function Donut({ items }: { items: [string, number][] }) {
  const total = items.reduce((a, [, v]) => a + Math.max(0, v), 0);
  const color = (n: string, i: number) => (n === "อื่นๆ" && items.length > 7 ? OTHER : TEALS[i % TEALS.length]);
  const R = 102.5; // กึ่งกลางระหว่างรัศมีใน 78 และนอก 127
  const C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <div className="ov-donut">
      <div style={{ height: 260, display: "grid", placeItems: "center" }}>
        <svg viewBox="0 0 260 260" width="260" height="260" role="img" aria-label="สัดส่วน">
          <g transform="rotate(-90 130 130)">
            {total > 0 ? (
              items.map(([n, v], i) => {
                const len = (Math.max(0, v) / total) * C;
                const seg = (
                  <circle key={n} cx="130" cy="130" r={R} fill="none" stroke={color(n, i)} strokeWidth={49}
                    strokeDasharray={`${Math.max(0, len - 1)} ${C - Math.max(0, len - 1)}`} strokeDashoffset={-offset}>
                    <title>{`${n}: ${fmt(v)}`}</title>
                  </circle>
                );
                offset += len;
                return seg;
              })
            ) : (
              <circle cx="130" cy="130" r={R} fill="none" stroke={OTHER} strokeWidth={49} />
            )}
          </g>
        </svg>
      </div>
      <ul className="ov-list">
        {items.map(([n, v], i) => (
          <li key={n}>
            <span><i className="dot" style={{ background: color(n, i) }} />{n}</span>
            <span className="num">{fmt(v)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const W = 640; // ความกว้าง viewBox (ย่อ/ขยายตามกล่อง)
const PAD = { l: 64, r: 30, t: 10, b: 46 };

function Axes({ h, labels, ticks, top }: { h: number; labels: string[]; ticks: number[]; top: number }) {
  const ih = h - PAD.t - PAD.b;
  const iw = W - PAD.l - PAD.r;
  const x = (i: number) => PAD.l + (iw * (i + 0.5)) / labels.length;
  return (
    <g fontSize="9" fill={AXIS}>
      {ticks.map((t) => {
        const y = PAD.t + ih - (t / top) * ih;
        return (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y} y2={y} stroke={GRID} />
            <text x={PAD.l - 6} y={y + 3} textAnchor="end">{yTick(t)}</text>
          </g>
        );
      })}
      <line x1={PAD.l} x2={W - PAD.r} y1={PAD.t + ih} y2={PAD.t + ih} stroke="#c9d3d3" />
      {labels.map((m, i) => (
        <text key={i} transform={`translate(${x(i)} ${PAD.t + ih + 12}) rotate(-45)`} textAnchor="end">{m}</text>
      ))}
    </g>
  );
}

export function StackBars({ data, done, total }: { data: Record<string, string | number>[]; done: string; total: string }) {
  const h = 250;
  const rows = data.map((d) => ({ m: String(d.m), done: Number(d[done]) || 0, total: Math.max(Number(d[total]) || 0, Number(d[done]) || 0) }));
  const { top, ticks } = scale(Math.max(0, ...rows.map((r) => r.total)));
  const ih = h - PAD.t - PAD.b;
  const iw = W - PAD.l - PAD.r;
  const bw = Math.min(26, (iw / Math.max(1, rows.length)) * 0.7);
  return (
    <div style={{ height: h }}>
      <svg viewBox={`0 0 ${W} ${h}`} width="100%" height="100%" preserveAspectRatio="none" role="img" aria-label={`${done} เทียบ ${total}`}>
        <Axes h={h} labels={rows.map((r) => r.m)} ticks={ticks} top={top} />
        {rows.map((r, i) => {
          const cx = PAD.l + (iw * (i + 0.5)) / rows.length;
          const yDone = PAD.t + ih - (r.done / top) * ih;
          const yTotal = PAD.t + ih - (r.total / top) * ih;
          return (
            <g key={i}>
              <title>{`${r.m}: ${done} ${fmt(r.done)} / ${total} ${fmt(r.total)}`}</title>
              <rect x={cx - bw / 2} y={yTotal} width={bw} height={yDone - yTotal} fill="#d1dcdc" />
              <rect x={cx - bw / 2} y={yDone} width={bw} height={PAD.t + ih - yDone} fill="#008b91" />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function IncomeExpense({ months }: { months: [string, number, number][] }) {
  const h = 300;
  const { top, ticks } = scale(Math.max(0, ...months.flatMap(([, a, b]) => [a, b])));
  const ih = h - PAD.t - PAD.b;
  const iw = W - PAD.l - PAD.r;
  const x = (i: number) => PAD.l + (iw * (i + 0.5)) / Math.max(1, months.length);
  const y = (v: number) => PAD.t + ih - (Math.max(0, v) / top) * ih;
  const line = (k: 1 | 2) => months.map((m, i) => `${x(i)},${y(m[k])}`).join(" ");
  const base = PAD.t + ih;
  return (
    <div style={{ height: h }}>
      <svg viewBox={`0 0 ${W} ${h}`} width="100%" height="100%" preserveAspectRatio="none" role="img" aria-label="รายรับและรายจ่ายรายเดือน">
        <Axes h={h} labels={months.map(([m]) => m)} ticks={ticks} top={top} />
        {months.length > 0 && (
          <polygon points={`${x(0)},${base} ${line(1)} ${x(months.length - 1)},${base}`} fill="#008b91" fillOpacity={0.1} />
        )}
        <polyline points={line(1)} fill="none" stroke="#008b91" strokeWidth={1.5} />
        <polyline points={line(2)} fill="none" stroke="#6fb8ac" strokeWidth={1.5} />
        {months.map(([m, inc, exp], i) => (
          <g key={i}>
            <circle cx={x(i)} cy={y(inc)} r={2.5} fill="#008b91"><title>{`${m} รายรับ ${fmt(inc)}`}</title></circle>
            <circle cx={x(i)} cy={y(exp)} r={2.5} fill="#6fb8ac"><title>{`${m} รายจ่าย ${fmt(exp)}`}</title></circle>
          </g>
        ))}
      </svg>
    </div>
  );
}
