"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { adminFont as plex } from "@/components/admin/font";
import { defaults, type Field, type Fields, type Loc } from "@/lib/cms/fields";
import { SITE_PAGES, type PageKey } from "@/lib/cms/pages";

// ฟอร์มแก้ไขเนื้อหาหน้าเว็บ สร้างจาก schema ใน lib/cms/pages.ts อัตโนมัติ
// ข้อความแก้ได้ทั้งภาษาไทยและอังกฤษคู่กัน รูปอัปโหลดใหม่หรือวางลิงก์ได้


type Data = Record<string, unknown>;

const inputCls =
  "w-full rounded-lg border border-[#c4d7d7] bg-white px-3 py-2 text-[15px] text-[#10292b] placeholder:text-[#8aa0a2] " +
  "focus-visible:border-[#008080] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/30";
const smallBtn =
  "h-8 rounded-lg border border-[#c4d7d7] bg-white px-2.5 text-sm text-[#10292b] hover:bg-[#f3f9f9] disabled:opacity-40 " +
  "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/30";

const fmt = new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });

// ───────── ช่องข้อความ 2 ภาษา ─────────
function LocInput({ field, value, onChange, id }: { field: Extract<Field, { type: "text" | "textarea" }>; value: Loc; onChange: (v: Loc) => void; id: string }) {
  const multi = field.type === "textarea";
  const rows = multi ? (field.rows ?? 3) : undefined;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {(["th", "en"] as const).map((l) => {
        const props = {
          id: `${id}-${l}`,
          lang: l,
          value: value[l],
          maxLength: field.max,
          placeholder: l === "en" ? "ว่างไว้ = แสดงภาษาไทย" : "",
          className: inputCls,
          onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange({ ...value, [l]: e.target.value }),
        };
        return (
          <div key={l} className="flex flex-col">
            <label htmlFor={props.id} className="mb-1 text-xs font-medium uppercase tracking-wide text-[#53696b]">
              {l === "th" ? "ไทย" : "English"}
            </label>
            {multi ? <textarea {...props} rows={rows} className={`${inputCls} leading-relaxed`} /> : <input {...props} />}
          </div>
        );
      })}
    </div>
  );
}

// ───────── ช่องรูป ─────────
export function ImageInput({ value, def, onChange, id }: { value: string; def: string; onChange: (v: string) => void; id: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/admin/media", { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setError(data.message ?? "อัปโหลดไม่สำเร็จ");
      onChange(data.url);
    } catch {
      setError("อัปโหลดไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-wrap items-start gap-3">
      {value ? (
        // eslint-disable-next-line @next/next/no-img-element -- พรีวิวรูป
        <img src={value} alt="" className="h-24 w-36 rounded-lg border border-[#d4e3e3] bg-[#eef5f5] object-cover" />
      ) : (
        <div className="grid h-24 w-36 place-items-center rounded-lg border border-dashed border-[#c4d7d7] text-sm text-[#8aa0a2]">ไม่มีรูป</div>
      )}
      <div className="flex min-w-[14rem] flex-1 flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <label className={`${smallBtn} inline-flex cursor-pointer items-center ${busy ? "pointer-events-none opacity-50" : ""}`}>
            {busy ? "กำลังอัปโหลด..." : "อัปโหลดรูปใหม่"}
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={upload} className="sr-only" />
          </label>
          {value !== def && (
            <button type="button" className={smallBtn} onClick={() => onChange(def)}>
              ใช้รูปเดิม
            </button>
          )}
        </div>
        <input
          id={id}
          aria-label="ลิงก์รูป"
          className={`${inputCls} text-sm`}
          value={value}
          onChange={(e) => onChange(e.target.value.trim())}
          placeholder="/site/... หรือ https://..."
        />
        {error && <p className="text-sm text-[#b3261e]">{error}</p>}
      </div>
    </div>
  );
}

// ───────── ช่องทั่วไป (เลือกตามชนิด) ─────────
function FieldInput({ field, value, onChange, id }: { field: Field; value: unknown; onChange: (v: unknown) => void; id: string }) {
  switch (field.type) {
    case "text":
    case "textarea":
      return <LocInput field={field} value={value as Loc} onChange={onChange} id={id} />;
    case "image":
      return <ImageInput value={value as string} def={field.default} onChange={onChange} id={id} />;
    case "select":
      return (
        <select id={id} className={`${inputCls} max-w-xs`} value={value as string} onChange={(e) => onChange(e.target.value)}>
          {field.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
    case "group":
      return <FieldsForm fields={field.fields} value={value as Data} onChange={onChange} id={id} />;
    case "list":
      return <ListInput field={field} value={value as Data[]} onChange={onChange} id={id} />;
  }
}

function FieldsForm({ fields, value, onChange, id }: { fields: Fields; value: Data; onChange: (v: Data) => void; id: string }) {
  return (
    <div className="grid gap-5">
      {Object.entries(fields).map(([k, f]) => (
        <div key={k}>
          {f.type !== "group" && (
            <div className="mb-1.5">
              <label htmlFor={`${id}-${k}${f.type === "text" || f.type === "textarea" ? "-th" : ""}`} className="text-sm font-medium text-[#10292b]">
                {f.label}
              </label>
              {f.help && <p className="text-xs text-[#53696b]">{f.help}</p>}
            </div>
          )}
          {f.type === "group" ? (
            <fieldset className="rounded-lg border border-[#e3eded] p-4">
              <legend className="px-1 text-sm font-medium">{f.label}</legend>
              <FieldInput field={f} value={value[k]} onChange={(v) => onChange({ ...value, [k]: v })} id={`${id}-${k}`} />
            </fieldset>
          ) : (
            <FieldInput field={f} value={value[k]} onChange={(v) => onChange({ ...value, [k]: v })} id={`${id}-${k}`} />
          )}
        </div>
      ))}
    </div>
  );
}

// ───────── รายการ (เพิ่ม/ลบ/เลื่อนลำดับ) ─────────
function ListInput({ field, value, onChange, id }: { field: Extract<Field, { type: "list" }>; value: Data[]; onChange: (v: Data[]) => void; id: string }) {
  const move = (i: number, d: number) => {
    const next = [...value];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  const max = field.max ?? 50;
  // รายการที่มีแค่รูป (เช่น ภาพพื้นหลังหลายรูป) แสดงแบบตารางย่อ
  const imageOnly = Object.values(field.fields).every((f) => f.type === "image");
  return (
    <div className="grid gap-3">
      <div className={imageOnly ? "grid gap-3 sm:grid-cols-2" : "grid gap-3"}>
        {value.map((item, i) => (
          <div key={i} className="rounded-lg border border-[#d4e3e3] bg-[#f6fbfb] p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-[#3d5456]">
                {field.itemLabel} {i + 1}
              </span>
              <div className="flex gap-1.5">
                <button type="button" className={smallBtn} aria-label="เลื่อนขึ้น" disabled={i === 0} onClick={() => move(i, -1)}>
                  ↑
                </button>
                <button type="button" className={smallBtn} aria-label="เลื่อนลง" disabled={i === value.length - 1} onClick={() => move(i, 1)}>
                  ↓
                </button>
                <button
                  type="button"
                  className={`${smallBtn} text-[#b3261e]`}
                  disabled={value.length <= (field.min ?? 0)}
                  onClick={() => window.confirm(`ลบ${field.itemLabel} ${i + 1}?`) && onChange(value.filter((_, j) => j !== i))}
                >
                  ลบ
                </button>
              </div>
            </div>
            <FieldsForm fields={field.fields} value={item} onChange={(v) => onChange(value.map((x, j) => (j === i ? v : x)))} id={`${id}-${i}`} />
          </div>
        ))}
      </div>
      {value.length < max && (
        <button
          type="button"
          className={`${smallBtn} h-10 justify-self-start px-4 font-medium text-[#008080]`}
          onClick={() => onChange([...value, blankItem(field.fields)])}
        >
          + เพิ่ม{field.itemLabel}
        </button>
      )}
    </div>
  );
}

// รายการใหม่: ข้อความว่าง รูปว่าง ตัวเลือกใช้ค่าแรก
function blankItem(fields: Fields): Data {
  const d = defaults(fields) as Data;
  const clear = (fs: Fields, v: Data): Data =>
    Object.fromEntries(
      Object.entries(fs).map(([k, f]) => {
        if (f.type === "text" || f.type === "textarea") return [k, { th: "", en: "" }];
        if (f.type === "image") return [k, ""];
        if (f.type === "group") return [k, clear(f.fields, v[k] as Data)];
        if (f.type === "list") return [k, []];
        return [k, v[k]];
      })
    );
  return clear(fields, d);
}

// ───────── หน้าแก้ไข ─────────
export default function PageEditor({ pageKey }: { pageKey: PageKey }) {
  const page = SITE_PAGES[pageKey];
  const fields = page.fields as Fields;
  const [data, setData] = useState<Data | null>(null);
  const [saved, setSaved] = useState("");
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    fetch(`/api/admin/site-pages/${pageKey}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((res) => {
        setData(res.data);
        setSaved(JSON.stringify(res.data));
        setUpdatedAt(res.updatedAt);
      })
      .catch(() => setNotice({ ok: false, text: "โหลดเนื้อหาไม่สำเร็จ" }));
  }, [pageKey]);

  const dirty = data !== null && JSON.stringify(data) !== saved;

  // เตือนเมื่อจะออกจากหน้าโดยยังไม่บันทึก
  useEffect(() => {
    if (!dirty) return;
    const onLeave = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  async function send(method: "PUT" | "DELETE") {
    if (method === "DELETE" && !window.confirm(`คืนข้อความและรูปของหน้า "${page.label}" กลับเป็นค่าเริ่มต้นทั้งหมด?`)) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/site-pages/${pageKey}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: method === "PUT" ? JSON.stringify({ data }) : undefined,
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) return setNotice({ ok: false, text: out.message ?? "บันทึกไม่สำเร็จ" });
      setData(out.data);
      setSaved(JSON.stringify(out.data));
      setUpdatedAt(out.updatedAt);
      setNotice({ ok: true, text: method === "PUT" ? "บันทึกแล้ว หน้าเว็บแสดงข้อความใหม่แล้ว" : "คืนค่าเริ่มต้นแล้ว" });
    } catch {
      setNotice({ ok: false, text: "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองอีกครั้ง" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={`${plex.className} min-h-dvh text-[#10292b]`}>
      <div className="mx-auto max-w-5xl px-5 pb-32 pt-8 md:px-8 md:pt-10">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-[#53696b]">เนื้อหาเว็บไซต์</p>
            <h1 className="text-3xl font-semibold">{page.label}</h1>
            <p className="mt-2 text-sm text-[#53696b]">
              {updatedAt ? `แก้ไขล่าสุด ${fmt.format(new Date(updatedAt))}` : "ยังใช้ข้อความเริ่มต้นจากต้นแบบ"}
            </p>
          </div>
          {pageKey !== "layout" && (
            <div className="flex gap-2">
              {(["th", "en"] as const).map((l) => (
                <a
                  key={l}
                  href={`/${l}${page.path}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center rounded-lg border border-[#c4d7d7] bg-white px-3 text-sm font-medium hover:bg-[#f3f9f9]"
                >
                  ดูหน้าเว็บ {l.toUpperCase()} ↗
                </a>
              ))}
            </div>
          )}
        </header>

        {notice && (
          <div
            role="status"
            className={`mb-4 rounded-lg border px-3.5 py-3 text-sm ${
              notice.ok ? "border-[#b9e2c8] bg-[#ddf3e5] text-[#1b6e3c]" : "border-[#f2b8b5] bg-[#fdecea] text-[#b3261e]"
            }`}
          >
            {notice.text}
          </div>
        )}

        {!data ? (
          <p className="text-[#53696b]">{notice ? "" : "กำลังโหลด..."}</p>
        ) : (
          <div className="grid gap-6">
            {Object.entries(fields).map(([k, f]) => (
              <section key={k} className="rounded-2xl border border-[#d4e3e3] bg-white shadow-[0_1px_3px_rgba(16,41,43,0.06)] p-5 md:p-6">
                <h2 className="mb-1 text-lg font-semibold">{f.label}</h2>
                {f.help && <p className="mb-3 text-sm text-[#53696b]">{f.help}</p>}
                <div className="mt-4">
                  {f.type === "group" ? (
                    <FieldsForm fields={f.fields} value={data[k] as Data} onChange={(v) => setData({ ...data, [k]: v })} id={k} />
                  ) : (
                    <FieldInput field={f} value={data[k]} onChange={(v) => setData({ ...data, [k]: v })} id={k} />
                  )}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {/* แถบบันทึกด้านล่าง */}
      {data && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#d4e3e3] bg-white/95 backdrop-blur md:left-64">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-3 md:px-8">
            <button
              type="button"
              onClick={() => send("DELETE")}
              disabled={busy}
              className="h-10 rounded-lg px-3 text-sm text-[#b3261e] hover:bg-[#fdecea] disabled:opacity-50"
            >
              คืนค่าเริ่มต้นทั้งหน้า
            </button>
            <div className="flex items-center gap-3">
              <span className="text-sm text-[#53696b]">{dirty ? "มีการแก้ไขที่ยังไม่บันทึก" : "บันทึกแล้ว"}</span>
              <button
                type="button"
                onClick={() => setData(JSON.parse(saved))}
                disabled={busy || !dirty}
                className="h-10 rounded-lg border border-[#c4d7d7] px-4 text-sm font-medium hover:bg-[#f3f9f9] disabled:opacity-50"
              >
                ยกเลิกการแก้ไข
              </button>
              <button
                type="button"
                onClick={() => send("PUT")}
                disabled={busy || !dirty}
                className="h-10 rounded-lg bg-[#008080] px-6 font-semibold text-white hover:bg-[#006666] shadow-[0_6px_16px_-8px_rgba(0,128,128,0.7)] disabled:cursor-not-allowed disabled:bg-[#8fc7c7]"
              >
                {busy ? "กำลังบันทึก..." : "บันทึก"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
