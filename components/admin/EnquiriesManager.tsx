"use client";

import { useEffect, useMemo, useState } from "react";
import { IBM_Plex_Sans_Thai } from "next/font/google";
import {
  ENQUIRY_OPEN,
  ENQUIRY_STATUS,
  ENQUIRY_STATUSES,
  ENQUIRY_STEPS,
  isEnquiryStatus,
  type Enquiry,
  type EnquiryEvent,
  type EnquiryStatus,
} from "@/lib/enquiries";

// ข้อความจากแบบฟอร์ม "ติดต่อเรา" บนเว็บไซต์ + ติดตามขั้นตอนงาน
// ใหม่ → กำลังพิจารณา → ติดต่อลูกค้าแล้ว → เสนอราคาแล้ว → กำลังดำเนินงาน → เสร็จสิ้น (หรือ ยกเลิก)

const plex = IBM_Plex_Sans_Thai({ subsets: ["thai", "latin"], weight: ["400", "500", "600"] });
const fmt = new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });
const mb = (n: number) => (n / 1024 / 1024).toFixed(1) + " MB";
const btn =
  "h-9 rounded-md border border-[#c9d2d9] bg-white px-3 text-sm font-medium text-[#15222c] hover:bg-[#f7f9fa] disabled:opacity-40 " +
  "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/30";
const primary =
  "h-9 rounded-md bg-[#1d5fbf] px-4 text-sm font-semibold text-white hover:bg-[#174d9c] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/30";

type Filter = "all" | "open" | EnquiryStatus;

async function fetchAll(): Promise<Enquiry[]> {
  const res = await fetch("/api/admin/enquiries");
  if (!res.ok) throw new Error("load failed");
  return res.json();
}

// แถบขั้นตอนเล็ก ๆ ในรายการ
function MiniProgress({ status }: { status: EnquiryStatus }) {
  if (status === "cancelled") return null;
  const at = ENQUIRY_STEPS.indexOf(status);
  return (
    <span className="hidden items-center gap-1 sm:flex" aria-hidden="true">
      {ENQUIRY_STEPS.map((s, i) => (
        <span key={s} className={`h-1.5 w-4 rounded-full ${i <= at ? "bg-[#008080]" : "bg-[#d5dce1]"}`} />
      ))}
    </span>
  );
}

// แถบขั้นตอนเต็ม (กดเพื่อเปลี่ยนสถานะ)
function Stepper({ status, busy, onPick }: { status: EnquiryStatus; busy: boolean; onPick: (s: EnquiryStatus) => void }) {
  const at = status === "cancelled" ? -1 : ENQUIRY_STEPS.indexOf(status);
  return (
    <ol className="grid grid-cols-3 gap-2 sm:grid-cols-6" aria-label="ขั้นตอนการดำเนินงาน">
      {ENQUIRY_STEPS.map((s, i) => {
        const done = i < at;
        const current = i === at;
        return (
          <li key={s}>
            <button
              type="button"
              disabled={busy || current}
              onClick={() => onPick(s)}
              aria-current={current ? "step" : undefined}
              title={ENQUIRY_STATUS[s].hint}
              className={`flex h-full w-full flex-col items-start gap-1 rounded-md border px-2.5 py-2 text-left text-xs transition-colors disabled:cursor-default ${
                current
                  ? "border-[#008080] bg-[#008080] text-white"
                  : done
                    ? "border-[#9ccfcf] bg-[#eef8f8] text-[#005c5c] hover:bg-[#e0f2f2]"
                    : "border-[#d5dce1] bg-white text-[#5b6b78] hover:bg-[#f7f9fa]"
              }`}
            >
              <span className="font-semibold tabular-nums">{done ? "✓" : i + 1}</span>
              <span className="leading-snug">{ENQUIRY_STATUS[s].label}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export default function EnquiriesManager() {
  const [list, setList] = useState<Enquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [comment, setComment] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    // ลิงก์จากหน้าภาพรวม: ?status=open|new|... และ ?id=<ข้อความ>
    const q = new URLSearchParams(window.location.search);
    const s = q.get("status");
    const id = q.get("id");
    fetchAll()
      .then((rows) => {
        setList(rows);
        if (s === "open" || isEnquiryStatus(s)) setFilter(s);
        const hit = id && rows.find((r) => r.id === id);
        if (hit) {
          setOpenId(hit.id);
          setNote(hit.note);
        }
      })
      .catch(() => setError("โหลดข้อความไม่สำเร็จ"))
      .finally(() => setLoading(false));
  }, []);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list.filter(
      (e) =>
        (filter === "all" || (filter === "open" ? ENQUIRY_OPEN.includes(e.status) : e.status === filter)) &&
        (!q || [e.name, e.phone, e.topic, e.message].some((v) => v.toLowerCase().includes(q)))
    );
  }, [list, filter, query]);
  const count = (s: EnquiryStatus) => list.filter((e) => e.status === s).length;
  const openCount = list.filter((e) => ENQUIRY_OPEN.includes(e.status)).length;

  async function patch(e: Enquiry, body: { status?: EnquiryStatus; comment?: string; note?: string }) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/enquiries/${e.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.message || "บันทึกไม่สำเร็จ");
      setList((l) =>
        l.map((x) =>
          x.id === e.id
            ? {
                ...x,
                status: json.status,
                note: json.note,
                updatedAt: json.updatedAt,
                events: json.event ? [json.event as EnquiryEvent, ...x.events] : x.events,
              }
            : x
        )
      );
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(e: Enquiry, status: EnquiryStatus) {
    if (status === "cancelled" && !window.confirm(`ยกเลิกงานของ ${e.name}?`)) return;
    if (await patch(e, { status, comment })) setComment("");
  }

  async function addComment(e: Enquiry) {
    if (comment.trim() && (await patch(e, { comment }))) setComment("");
  }

  async function remove(e: Enquiry) {
    if (!window.confirm(`ลบข้อความจาก ${e.name} พร้อมไฟล์แนบและประวัติ? การลบย้อนกลับไม่ได้`)) return;
    const res = await fetch(`/api/admin/enquiries/${e.id}`, { method: "DELETE" });
    const json = await res.json().catch(() => null);
    if (res.ok) setList((l) => l.filter((x) => x.id !== e.id));
    else setError(json?.message || "ลบไม่สำเร็จ");
  }

  function toggle(e: Enquiry) {
    const opening = openId !== e.id;
    setOpenId(opening ? e.id : null);
    setComment("");
    setNote(e.note);
    // เปิดอ่านครั้งแรก → กำลังพิจารณา
    if (opening && e.status === "new") patch(e, { status: "reviewing" });
  }

  const chips: { key: Filter; label: string; n: number }[] = [
    { key: "all", label: "ทั้งหมด", n: list.length },
    { key: "open", label: "กำลังติดตาม", n: openCount },
    ...ENQUIRY_STATUSES.map((s) => ({ key: s as Filter, label: ENQUIRY_STATUS[s].label, n: count(s) })),
  ];

  return (
    <main className={`${plex.className} min-h-dvh text-[#15222c]`}>
      <div className="mx-auto max-w-5xl px-5 pb-16 pt-8 md:px-8 md:pt-10">
        <header className="mb-6">
          <h1 className="text-3xl font-semibold">ข้อความติดต่อ</h1>
          <p className="mt-2 text-[#5b6b78]">
            {loading ? "กำลังโหลด..." : `ทั้งหมด ${list.length} ข้อความ · ใหม่ ${count("new")} · กำลังติดตาม ${openCount}`}
          </p>
        </header>
        {error && (
          <div role="alert" className="mb-4 rounded-md border border-[#f2b8b5] bg-[#fdecea] px-3.5 py-3 text-sm text-[#b3261e]">
            {error}
          </div>
        )}

        <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="กรองตามสถานะ">
          {chips.map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={filter === c.key}
              onClick={() => setFilter(c.key)}
              className={`h-9 rounded-md border px-3 text-sm font-medium ${
                filter === c.key ? "border-[#1d5fbf] bg-[#1d5fbf] text-white" : "border-[#c9d2d9] bg-white hover:bg-[#f7f9fa]"
              }`}
            >
              {c.label} <span className="tabular-nums opacity-80">({c.n})</span>
            </button>
          ))}
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ค้นหาชื่อ เบอร์โทร เรื่อง หรือข้อความ"
          aria-label="ค้นหาข้อความ"
          className="mb-5 h-10 w-full rounded-md border border-[#c9d2d9] bg-white px-3 text-sm focus:border-[#1d5fbf] focus:outline-none focus:ring-4 focus:ring-[#1d5fbf]/20"
        />

        <ul className="grid gap-3">
          {shown.map((e) => {
            const open = openId === e.id;
            const st = ENQUIRY_STATUS[e.status];
            return (
              <li key={e.id} className={`rounded-lg border bg-white ${e.status === "new" ? "border-[#e0b450]" : "border-[#d5dce1]"}`}>
                <button
                  type="button"
                  onClick={() => toggle(e)}
                  aria-expanded={open}
                  className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 text-left"
                >
                  <span className={`shrink-0 rounded px-2 py-0.5 text-sm ${st.cls}`}>{st.label}</span>
                  <span className={`min-w-0 flex-1 truncate ${e.status === "new" ? "font-semibold" : "font-medium"}`}>
                    {e.name}
                    {e.topic && <span className="font-normal text-[#5b6b78]"> · {e.topic}</span>}
                  </span>
                  <MiniProgress status={e.status} />
                  {e.files.length > 0 && <span className="text-sm text-[#5b6b78]">📎 {e.files.length}</span>}
                  <span className="text-sm text-[#5b6b78]">{fmt.format(new Date(e.createdAt))}</span>
                </button>
                {open && (
                  <div className="space-y-6 border-t border-[#e6ebee] px-5 py-5">
                    {/* ขั้นตอนงาน */}
                    <section aria-labelledby={`step-${e.id}`}>
                      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                        <h3 id={`step-${e.id}`} className="text-sm font-semibold">
                          ขั้นตอนการดำเนินงาน
                        </h3>
                        <p className="text-xs text-[#5b6b78]">
                          ตอนนี้: <span className="font-medium text-[#15222c]">{st.label}</span> — {st.hint}
                        </p>
                      </div>
                      {e.status === "cancelled" && (
                        <p className="mb-2 rounded-md bg-[#eceff1] px-3 py-2 text-sm text-[#5b6b78]">งานนี้ถูกยกเลิก กดขั้นตอนด้านล่างเพื่อเปิดงานอีกครั้ง</p>
                      )}
                      <Stepper status={e.status} busy={busy} onPick={(s) => changeStatus(e, s)} />
                      <label className="mt-3 block text-sm">
                        <span className="mb-1 block text-[#5b6b78]">ความเห็น (บันทึกพร้อมการเปลี่ยนขั้นตอน หรือกด “เพิ่มในประวัติ”)</span>
                        <textarea
                          value={comment}
                          onChange={(ev) => setComment(ev.target.value)}
                          rows={2}
                          maxLength={1000}
                          placeholder="เช่น โทรคุยแล้ว นัดเข้าดูหน้างานวันพฤหัส"
                          className="w-full rounded-md border border-[#c9d2d9] px-3 py-2 text-sm focus:border-[#1d5fbf] focus:outline-none focus:ring-4 focus:ring-[#1d5fbf]/20"
                        />
                      </label>
                      <div className="mt-2 flex flex-wrap justify-end gap-2">
                        {e.status !== "cancelled" && (
                          <button type="button" className={btn} disabled={busy} onClick={() => changeStatus(e, "cancelled")}>
                            ยกเลิกงาน
                          </button>
                        )}
                        <button type="button" className={primary} disabled={busy || !comment.trim()} onClick={() => addComment(e)}>
                          เพิ่มในประวัติ
                        </button>
                      </div>
                    </section>

                    {/* ข้อมูลลูกค้า */}
                    <section>
                      <dl className="grid gap-2 text-sm sm:grid-cols-[8rem_1fr]">
                        <dt className="text-[#5b6b78]">ชื่อ / บริษัท</dt>
                        <dd>{e.name}</dd>
                        <dt className="text-[#5b6b78]">เบอร์โทร</dt>
                        <dd>
                          <a href={`tel:${e.phone.replace(/[^\d+]/g, "")}`} className="text-[#1d5fbf] hover:underline">
                            {e.phone}
                          </a>
                        </dd>
                        <dt className="text-[#5b6b78]">เรื่อง</dt>
                        <dd>{e.topic || "–"}</dd>
                        <dt className="text-[#5b6b78]">ส่งจากหน้า</dt>
                        <dd>{e.locale === "en" ? "ภาษาอังกฤษ" : "ภาษาไทย"}</dd>
                        <dt className="text-[#5b6b78]">ได้รับเมื่อ</dt>
                        <dd>{fmt.format(new Date(e.createdAt))}</dd>
                      </dl>
                      <p className="mt-4 whitespace-pre-wrap rounded-md bg-[#f7f9fa] p-4 leading-relaxed">{e.message}</p>
                      {e.files.length > 0 && (
                        <div className="mt-4">
                          <p className="mb-2 text-sm font-medium">ไฟล์แนบ</p>
                          <ul className="grid gap-2">
                            {e.files.map((f) => (
                              <li key={f.id} className="flex flex-wrap items-center gap-3 rounded-md border border-[#e6ebee] p-2.5">
                                {f.mime.startsWith("image/") && (
                                  // eslint-disable-next-line @next/next/no-img-element -- ตัวอย่างรูปแนบ
                                  <img src={`/api/admin/enquiries/files/${f.id}?inline=1`} alt="" className="h-14 w-14 rounded object-cover" />
                                )}
                                <span className="min-w-0 flex-1 break-all text-sm">
                                  {f.name} · {mb(f.size)}
                                </span>
                                <a className={`${btn} inline-flex items-center`} href={`/api/admin/enquiries/files/${f.id}?inline=1`} target="_blank" rel="noreferrer">
                                  เปิดดู
                                </a>
                                <a className={`${btn} inline-flex items-center`} href={`/api/admin/enquiries/files/${f.id}`}>
                                  ดาวน์โหลด
                                </a>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </section>

                    {/* บันทึกภายใน */}
                    <section>
                      <label className="block text-sm">
                        <span className="mb-1 block font-semibold">บันทึกภายใน</span>
                        <span className="mb-2 block text-xs text-[#5b6b78]">เช่น เลขใบเสนอราคา ราคาที่เสนอ ผู้รับผิดชอบ (ลูกค้าไม่เห็น)</span>
                        <textarea
                          value={note}
                          onChange={(ev) => setNote(ev.target.value)}
                          rows={3}
                          maxLength={4000}
                          className="w-full rounded-md border border-[#c9d2d9] px-3 py-2 text-sm focus:border-[#1d5fbf] focus:outline-none focus:ring-4 focus:ring-[#1d5fbf]/20"
                        />
                      </label>
                      <div className="mt-2 flex justify-end">
                        <button type="button" className={btn} disabled={busy || note === e.note} onClick={() => patch(e, { note })}>
                          บันทึก
                        </button>
                      </div>
                    </section>

                    {/* ประวัติ */}
                    <section>
                      <h3 className="mb-2 text-sm font-semibold">ประวัติการดำเนินงาน</h3>
                      <ol className="space-y-3 border-l-2 border-[#d5dce1] pl-4">
                        {e.events.map((v) => (
                          <li key={v.id} className="relative text-sm">
                            <span className="absolute -left-[1.4rem] top-1.5 h-2.5 w-2.5 rounded-full bg-[#008080]" aria-hidden="true" />
                            <p>
                              <span className={`mr-2 rounded px-1.5 py-0.5 text-xs ${ENQUIRY_STATUS[v.status].cls}`}>{ENQUIRY_STATUS[v.status].label}</span>
                              <span className="text-[#5b6b78]">
                                {fmt.format(new Date(v.createdAt))}
                                {v.byName && ` · ${v.byName}`}
                              </span>
                            </p>
                            {v.note && <p className="mt-1 whitespace-pre-wrap">{v.note}</p>}
                          </li>
                        ))}
                        <li className="relative text-sm">
                          <span className="absolute -left-[1.4rem] top-1.5 h-2.5 w-2.5 rounded-full bg-[#c9d2d9]" aria-hidden="true" />
                          <span className="text-[#5b6b78]">{fmt.format(new Date(e.createdAt))} · ได้รับข้อความจากหน้าเว็บ</span>
                        </li>
                      </ol>
                    </section>

                    <div className="flex justify-start border-t border-[#e6ebee] pt-4">
                      <button type="button" className="h-9 rounded-md px-3 text-sm text-[#b3261e] hover:bg-[#fdecea]" onClick={() => remove(e)}>
                        ลบข้อความ
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {!loading && shown.length === 0 && <p className="py-12 text-center text-[#5b6b78]">ไม่มีข้อความในหมวดนี้</p>}
      </div>
    </main>
  );
}
