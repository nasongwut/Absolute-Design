"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { adminFont as plex } from "@/components/admin/font";
import { baht } from "@/lib/products";
import { SLUG_HINT, slugify } from "@/lib/slug";
import {
  formatDuration,
  parseServiceInput,
  type Service,
  type ServiceGroupWithCount,
} from "@/lib/services";


type Form = {
  slug: string;
  slugTouched: boolean; // แก้ slug เองแล้ว = ไม่สร้างจากชื่ออัตโนมัติอีก
  name: string;
  nameEn: string;
  code: string;
  groupId: string;
  price: string;
  hours: string;
  minutes: string;
  description: string;
  descriptionEn: string;
  imageUrl: string;
  isActive: boolean;
};

const blank: Form = {
  slug: "",
  slugTouched: false,
  name: "",
  nameEn: "",
  code: "",
  groupId: "",
  price: "",
  hours: "1",
  minutes: "0",
  description: "",
  descriptionEn: "",
  imageUrl: "",
  isActive: true,
};

type StatusFilter = "all" | "active" | "hidden";

const inputCls =
  "h-11 w-full rounded-lg border border-[#c4d7d7] bg-white px-3.5 text-[#10292b] placeholder:text-[#8aa0a2] " +
  "focus-visible:border-[#008080] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/30";

const btnSecondary =
  "h-9 rounded-lg border border-[#c4d7d7] px-3 text-sm font-medium text-[#10292b] hover:bg-[#f3f9f9] " +
  "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/30";

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("load failed");
  return res.json();
}

const fetchAll = () =>
  Promise.all([
    getJson<Service[]>("/api/admin/services"),
    getJson<ServiceGroupWithCount[]>("/api/admin/service-groups"),
  ]);

function Thumb({ src, name }: { src: string; name: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- รูปอาจเป็น data URL หรือโดเมนใดก็ได้
    <img src={src} alt="" className="h-11 w-11 shrink-0 rounded-lg border border-[#e3eded] object-cover" />
  ) : (
    <span
      aria-hidden="true"
      className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-[#e1f0ef] font-semibold text-[#14585a]"
    >
      {name.trim().charAt(0)}
    </span>
  );
}

export default function ServicesManager() {
  const params = useSearchParams();
  const [services, setServices] = useState<Service[]>([]);
  const [groups, setGroups] = useState<ServiceGroupWithCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // ค่าเริ่มต้นของตัวกรองอ่านจาก URL ได้ เช่น ?group=<id>
  const [q, setQ] = useState("");
  const [groupFilter, setGroupFilter] = useState(() => params.get("group") ?? "all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const [editing, setEditing] = useState<Service | "new" | null>(null);
  const [form, setForm] = useState<Form>(blank);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  async function load() {
    try {
      const [s, g] = await fetchAll();
      setServices(s);
      setGroups(g);
    } catch {
      setNotice({ ok: false, text: "โหลดรายการบริการไม่สำเร็จ" });
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    fetchAll()
      .then(([s, g]) => {
        setServices(s);
        setGroups(g);
      })
      .catch(() => setNotice({ ok: false, text: "โหลดรายการบริการไม่สำเร็จ" }))
      .finally(() => setLoading(false));
  }, []);

  const groupName = useMemo(() => new Map(groups.map((g) => [g.id, g.name])), [groups]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return services.filter(
      (x) =>
        (!s || x.name.toLowerCase().includes(s) || x.nameEn.toLowerCase().includes(s) || x.code.toLowerCase().includes(s)) &&
        (groupFilter === "all" || (groupFilter === "none" ? !x.groupId : x.groupId === groupFilter)) &&
        (statusFilter === "all" || (statusFilter === "active") === x.isActive)
    );
  }, [services, q, groupFilter, statusFilter]);

  const filtering = q || groupFilter !== "all" || statusFilter !== "all";
  const clearFilters = () => {
    setQ("");
    setGroupFilter("all");
    setStatusFilter("all");
  };
  const hiddenCount = services.filter((s) => !s.isActive).length;

  // ---- ลิ้นชักเพิ่ม/แก้ไข ----
  function openNew() {
    setForm({ ...blank, groupId: groupFilter !== "all" && groupFilter !== "none" ? groupFilter : "" });
    setFormError("");
    setEditing("new");
  }
  function openEdit(s: Service) {
    setForm({
      name: s.name,
      nameEn: s.nameEn,
      code: s.code,
      slug: s.slug,
      slugTouched: true,
      groupId: s.groupId ?? "",
      price: String(s.price),
      hours: String(Math.floor(s.durationMin / 60)),
      minutes: String(s.durationMin % 60),
      description: s.description,
      descriptionEn: s.descriptionEn,
      imageUrl: s.imageUrl,
      isActive: s.isActive,
    });
    setFormError("");
    setEditing(s);
  }
  function closeDrawer() {
    if (!saving) setEditing(null);
  }

  useEffect(() => {
    if (!editing) return;
    nameRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !saving && setEditing(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editing, saving]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => {
      const next = { ...f, [key]: value };
      // พิมพ์ชื่อแล้วสร้าง slug ให้อัตโนมัติ (จนกว่าจะแก้ slug เอง)
      if ((key === "name" || key === "nameEn") && !next.slugTouched) next.slug = slugify(next.nameEn.trim() || next.name);
      return next;
    });
    setFormError("");
  };

  // อัปโหลดรูปไปเก็บในฐานข้อมูล (/media/<id>)
  const [uploading, setUploading] = useState(false);
  async function onImage(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/admin/media", { method: "POST", body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message ?? "อัปโหลดรูปไม่สำเร็จ");
      set("imageUrl", data.url);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "อัปโหลดรูปไม่สำเร็จ");
    } finally {
      setUploading(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const h = Number(form.hours || 0);
    const m = Number(form.minutes || 0);
    if (!Number.isInteger(h) || h < 0 || !Number.isInteger(m) || m < 0 || m > 59)
      return setFormError("ระยะเวลาต้องเป็นจำนวนเต็ม (นาที 0–59)");
    const check = parseServiceInput({
      ...form,
      price: form.price.trim() === "" ? "" : Number(form.price),
      durationMin: h * 60 + m,
    });
    if (!check.ok) return setFormError(check.message);

    setSaving(true);
    try {
      const isNew = editing === "new";
      const res = await fetch(
        isNew ? "/api/admin/services" : `/api/admin/services/${(editing as Service).id}`,
        {
          method: isNew ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(check.data),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setFormError(data.message ?? "บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง");
      await load();
      setEditing(null);
      setNotice({ ok: true, text: isNew ? `เพิ่ม ${check.data.name} แล้ว` : "บันทึกการเปลี่ยนแปลงแล้ว" });
    } catch {
      setFormError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองอีกครั้ง");
    } finally {
      setSaving(false);
    }
  }

  async function remove(s: Service) {
    if (!window.confirm(`ลบบริการ ${s.name} (${s.code})? การลบย้อนกลับไม่ได้`)) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/services/${s.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setFormError(data.message ?? "ลบไม่สำเร็จ");
      await load();
      setEditing(null);
      setNotice({ ok: true, text: `ลบ ${s.name} แล้ว` });
    } catch {
      setFormError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองอีกครั้ง");
    } finally {
      setSaving(false);
    }
  }

  // เปิด/ปิดให้บริการจากตารางได้ทันที
  async function toggleActive(s: Service) {
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/services/${s.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !s.isActive }),
      });
      if (!res.ok) throw new Error();
      const updated: Service = await res.json();
      setServices((list) => list.map((x) => (x.id === s.id ? updated : x)));
    } catch {
      setNotice({ ok: false, text: `เปลี่ยนสถานะ ${s.name} ไม่สำเร็จ` });
    }
  }

  return (
    <main className={`${plex.className} min-h-dvh text-[#10292b]`}>
      <div className="mx-auto max-w-6xl px-5 pb-16 pt-8 md:px-8 md:pt-10">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold">รายการบริการ</h1>
            <p className="mt-2 text-[#53696b]">
              {loading
                ? "กำลังโหลด..."
                : `บริการทั้งหมด ${services.length} รายการ เปิดให้บริการ ${services.length - hiddenCount} ปิดชั่วคราว ${hiddenCount}`}
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/ab-admin/services/groups"
              className="inline-flex h-11 items-center rounded-lg border border-[#c4d7d7] bg-white px-4 font-medium hover:bg-[#f3f9f9] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/30"
            >
              กลุ่มการให้บริการ
            </Link>
            <button
              type="button"
              onClick={openNew}
              className="h-11 rounded-lg bg-[#008080] px-5 font-semibold text-white hover:bg-[#006666] shadow-[0_6px_16px_-8px_rgba(0,128,128,0.7)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/40"
            >
              เพิ่มบริการ
            </button>
          </div>
        </header>

        {notice && (
          <div
            role="status"
            className={`mb-4 rounded-lg border px-3.5 py-3 text-sm ${
              notice.ok
                ? "border-[#b9e2c8] bg-[#ddf3e5] text-[#1b6e3c]"
                : "border-[#f2b8b5] bg-[#fdecea] text-[#b3261e]"
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* ตัวกรอง */}
        <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto_auto]">
          <input
            type="search"
            aria-label="ค้นหาบริการ"
            placeholder="ค้นหาชื่อบริการหรือรหัส"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className={inputCls}
          />
          <select
            aria-label="กรองตามกลุ่มการให้บริการ"
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            className={`${inputCls} sm:w-48`}
          >
            <option value="all">ทุกกลุ่ม</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
            <option value="none">ไม่มีกลุ่ม</option>
          </select>
          <select
            aria-label="กรองตามสถานะ"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className={`${inputCls} sm:w-44`}
          >
            <option value="all">ทุกสถานะ</option>
            <option value="active">เปิดให้บริการ</option>
            <option value="hidden">ปิดชั่วคราว</option>
          </select>
        </div>

        {/* ตารางบริการ */}
        <div className="overflow-x-auto rounded-2xl border border-[#d4e3e3] bg-white shadow-[0_1px_3px_rgba(16,41,43,0.06)]">
          <table className="w-full min-w-[50rem] text-left">
            <thead>
              <tr className="border-b border-[#d4e3e3] bg-[#f6fbfb] text-sm text-[#53696b]">
                <th scope="col" className="px-4 py-3 font-medium">บริการ</th>
                <th scope="col" className="px-4 py-3 font-medium">กลุ่ม</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">ค่าบริการ</th>
                <th scope="col" className="px-4 py-3 font-medium">ระยะเวลา</th>
                <th scope="col" className="px-4 py-3 font-medium">เปิดให้บริการ</th>
                <th scope="col" className="px-4 py-3"><span className="sr-only">จัดการ</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e3eded]">
              {filtered.map((s) => (
                <tr key={s.id} className={s.isActive ? "" : "text-[#667c7e]"}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Thumb src={s.imageUrl} name={s.name} />
                      <div className="min-w-0">
                        <p className={`truncate font-medium ${s.isActive ? "text-[#10292b]" : ""}`}>{s.name}</p>
                        <p className="truncate text-sm text-[#53696b]">
                          {s.code}
                          {!s.nameEn && <span className="text-[#7a5300]"> · ยังไม่มีภาษาอังกฤษ</span>}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {s.groupId ? groupName.get(s.groupId) ?? "–" : <span className="text-[#8aa0a2]">ไม่มีกลุ่ม</span>}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{baht(s.price)}</td>
                  <td className="px-4 py-3 text-sm">{formatDuration(s.durationMin)}</td>
                  <td className="px-4 py-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        role="switch"
                        aria-label={`เปิดให้บริการ ${s.name}`}
                        checked={s.isActive}
                        onChange={() => toggleActive(s)}
                        className="h-5 w-5 accent-[#008080]"
                      />
                      {s.isActive ? "เปิด" : "ปิด"}
                    </label>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {s.isActive && (
                      <a href={`/th/services/${s.slug}`} target="_blank" rel="noreferrer" className={`${btnSecondary} inline-flex items-center mr-2`} aria-label={`ดูบนเว็บ: ${s.name}`}>
                        ดู ↗
                      </a>
                    )}
                    <button type="button" onClick={() => openEdit(s)} className={btnSecondary}>
                      แก้ไข
                    </button>
                  </td>
                </tr>
              ))}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-[#53696b]">
                    <p>{filtering ? "ไม่พบบริการที่ตรงกับตัวกรอง" : "ยังไม่มีบริการ"}</p>
                    {filtering ? (
                      <button type="button" onClick={clearFilters} className="mt-2 text-sm font-medium text-[#008080] hover:underline">
                        ล้างตัวกรอง
                      </button>
                    ) : (
                      <button type="button" onClick={openNew} className="mt-2 text-sm font-medium text-[#008080] hover:underline">
                        เพิ่มบริการแรก
                      </button>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {!loading && filtering && filtered.length > 0 && (
          <p className="mt-3 text-sm text-[#53696b]">
            แสดง {filtered.length} จาก {services.length} รายการ ·{" "}
            <button type="button" onClick={clearFilters} className="font-medium text-[#008080] hover:underline">
              ล้างตัวกรอง
            </button>
          </p>
        )}
      </div>

      {/* ลิ้นชักเพิ่ม/แก้ไขบริการ */}
      {editing && (
        <div className="fixed inset-0 z-50">
          <button type="button" aria-label="ปิดหน้าต่าง" onClick={closeDrawer} className="absolute inset-0 bg-black/50" />
          <form
            onSubmit={submit}
            noValidate
            role="dialog"
            aria-modal="true"
            aria-labelledby="drawer-title"
            className={`${plex.className} absolute inset-y-0 right-0 flex w-full max-w-2xl flex-col bg-white text-[#10292b]`}
          >
            <div className="flex items-center justify-between border-b border-[#d4e3e3] px-6 py-4">
              <h2 id="drawer-title" className="text-xl font-semibold">
                {editing === "new" ? "เพิ่มบริการ" : "แก้ไขบริการ"}
              </h2>
              <button
                type="button"
                onClick={closeDrawer}
                className="h-9 rounded-lg px-3 text-sm text-[#53696b] hover:bg-[#eef5f5] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/30"
              >
                ปิด
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-6">
              {formError && (
                <div role="alert" className="mb-5 rounded-lg border border-[#f2b8b5] bg-[#fdecea] px-3.5 py-3 text-sm text-[#b3261e]">
                  {formError}
                </div>
              )}

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="flex flex-col">
                  <label htmlFor="s-name" className="mb-1.5 text-sm font-medium">ชื่อบริการ (ไทย)</label>
                  <input id="s-name" ref={nameRef} className={inputCls} value={form.name} onChange={(e) => set("name", e.target.value)} />
                </div>
                <div className="flex flex-col">
                  <label htmlFor="s-name-en" className="mb-1.5 text-sm font-medium">ชื่อบริการ (English)</label>
                  <input
                    id="s-name-en"
                    lang="en"
                    className={inputCls}
                    placeholder="ว่างไว้ = แสดงชื่อภาษาไทย"
                    value={form.nameEn}
                    onChange={(e) => set("nameEn", e.target.value)}
                  />
                </div>
                <div className="flex flex-col">
                  <label htmlFor="s-code" className="mb-1.5 text-sm font-medium">รหัสบริการ</label>
                  <input
                    id="s-code"
                    className={`${inputCls} uppercase`}
                    placeholder="เช่น SV-INSTALL"
                    value={form.code}
                    onChange={(e) => set("code", e.target.value)}
                  />
                </div>
                <div className="flex flex-col">
                  <label htmlFor="s-slug" className="mb-1.5 text-sm font-medium">ลิงก์ (slug)</label>
                  <input
                    id="s-slug"
                    lang="en"
                    className={inputCls}
                    placeholder="สร้างจากชื่ออัตโนมัติ"
                    title={SLUG_HINT}
                    value={form.slug}
                    aria-describedby="s-slug-hint"
                    onChange={(e) => {
                      setForm((f) => ({ ...f, slug: e.target.value, slugTouched: true }));
                      setFormError("");
                    }}
                  />
                  <p id="s-slug-hint" className="mt-1.5 text-sm text-[#53696b]">
                    /th/services/{form.slug || "…"}
                    <span className="sr-only"> · {SLUG_HINT}</span>
                  </p>
                </div>
                <div className="flex flex-col">
                  <label htmlFor="s-group" className="mb-1.5 text-sm font-medium">กลุ่มการให้บริการ</label>
                  <select id="s-group" className={inputCls} value={form.groupId} onChange={(e) => set("groupId", e.target.value)}>
                    <option value="">ไม่มีกลุ่ม</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col">
                  <label htmlFor="s-price" className="mb-1.5 text-sm font-medium">ค่าบริการ (บาท)</label>
                  <input
                    id="s-price"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    className={`${inputCls} tabular-nums`}
                    value={form.price}
                    onChange={(e) => set("price", e.target.value)}
                  />
                </div>
                <fieldset className="flex flex-col">
                  <legend className="mb-1.5 text-sm font-medium">ระยะเวลาโดยประมาณ</legend>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      inputMode="numeric"
                      min="0"
                      step="1"
                      aria-label="ชั่วโมง"
                      className={`${inputCls} tabular-nums`}
                      value={form.hours}
                      onChange={(e) => set("hours", e.target.value)}
                    />
                    <span className="shrink-0 text-sm text-[#53696b]">ชม.</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min="0"
                      max="59"
                      step="5"
                      aria-label="นาที"
                      className={`${inputCls} tabular-nums`}
                      value={form.minutes}
                      onChange={(e) => set("minutes", e.target.value)}
                    />
                    <span className="shrink-0 text-sm text-[#53696b]">นาที</span>
                  </div>
                  <p className="mt-1.5 text-sm text-[#53696b]">ใส่ 0 ทั้งสองช่องถ้าไม่ระบุ</p>
                </fieldset>
                <div className="flex flex-col sm:col-span-2">
                  <label className="inline-flex cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      role="switch"
                      checked={form.isActive}
                      onChange={(e) => set("isActive", e.target.checked)}
                      className="h-5 w-5 accent-[#008080]"
                    />
                    <span className="text-sm font-medium">เปิดให้บริการ</span>
                  </label>
                </div>
                <div className="flex flex-col sm:col-span-2">
                  <label htmlFor="s-desc" className="mb-1.5 text-sm font-medium">รายละเอียด (ไทย)</label>
                  <textarea
                    id="s-desc"
                    rows={4}
                    className={`${inputCls} h-auto py-2.5`}
                    value={form.description}
                    onChange={(e) => set("description", e.target.value)}
                  />
                </div>
                <div className="flex flex-col sm:col-span-2">
                  <label htmlFor="s-desc-en" className="mb-1.5 text-sm font-medium">รายละเอียด (English)</label>
                  <textarea
                    id="s-desc-en"
                    lang="en"
                    rows={4}
                    className={`${inputCls} h-auto py-2.5`}
                    value={form.descriptionEn}
                    onChange={(e) => set("descriptionEn", e.target.value)}
                  />
                </div>
              </div>

              <div className="mt-8 border-t border-[#d4e3e3] pt-6">
                <h3 className="mb-3 text-sm font-medium">รูปบริการ</h3>
                <div className="flex flex-wrap items-start gap-4">
                  {form.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- พรีวิวรูปที่เลือก
                    <img src={form.imageUrl} alt="ตัวอย่างรูปบริการ" className="h-28 w-28 rounded-lg border border-[#d4e3e3] object-cover" />
                  ) : (
                    <div className="grid h-28 w-28 place-items-center rounded-lg border border-dashed border-[#c4d7d7] text-sm text-[#8aa0a2]">
                      ไม่มีรูป
                    </div>
                  )}
                  <div className="flex min-w-[14rem] flex-1 flex-col gap-2">
                    <div className="flex gap-2">
                      <label className={`${btnSecondary} inline-flex cursor-pointer items-center ${uploading ? "pointer-events-none opacity-50" : ""}`}>
                        {uploading ? "กำลังอัปโหลด..." : "อัปโหลดรูป"}
                        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={onImage} className="sr-only" />
                      </label>
                      {form.imageUrl && (
                        <button type="button" onClick={() => set("imageUrl", "")} className={btnSecondary}>
                          ลบรูป
                        </button>
                      )}
                    </div>
                    <label htmlFor="s-img" className="text-sm text-[#53696b]">หรือวางลิงก์รูป</label>
                    <input
                      id="s-img"
                      type="url"
                      placeholder="https://"
                      className={inputCls}
                      value={form.imageUrl.startsWith("data:") ? "" : form.imageUrl}
                      onChange={(e) => set("imageUrl", e.target.value)}
                    />
                    <p className="text-sm text-[#53696b]">PNG, JPG หรือ WebP ไม่เกิน 8 MB</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-[#d4e3e3] px-6 py-4">
              {editing !== "new" ? (
                <button
                  type="button"
                  onClick={() => remove(editing)}
                  disabled={saving}
                  className="h-11 rounded-lg px-4 text-[#b3261e] hover:bg-[#fdecea] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#b3261e]/25 disabled:opacity-50"
                >
                  ลบบริการ
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={closeDrawer}
                  disabled={saving}
                  className="h-11 rounded-lg border border-[#c4d7d7] px-5 font-medium hover:bg-[#f3f9f9] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/30 disabled:opacity-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-11 rounded-lg bg-[#008080] px-6 font-semibold text-white hover:bg-[#006666] shadow-[0_6px_16px_-8px_rgba(0,128,128,0.7)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/40 disabled:cursor-not-allowed disabled:bg-[#8fc7c7]"
                >
                  {saving ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
