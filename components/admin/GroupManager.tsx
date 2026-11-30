"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { adminFont as plex } from "@/components/admin/font";
import { SLUG_HINT, slugify } from "@/lib/slug";
// กลุ่มทั่วไป: ใช้ร่วมกันทั้งกลุ่มสินค้า กลุ่มการให้บริการ และกลุ่มเนื้อหา
export type Group = {
  id: string;
  name: string;
  slug: string;
  nameEn: string;
  description: string;
  descriptionEn: string;
  count: number;
};

export type GroupManagerProps = {
  api: string; // เช่น /api/admin/categories
  countKey: string; // ชื่อฟิลด์จำนวนสมาชิกใน API เช่น productCount
  itemsHref: (id: string) => string; // ลิงก์ไปหน้ารายการที่กรองตามกลุ่ม
  publicPath?: string; // หน้าเว็บของกลุ่ม เช่น /th/products/category (ต่อท้ายด้วย /<slug>)
  t: { title: string; group: string; item: string; unit: string };
};


const inputCls =
  "h-11 w-full rounded-lg border border-[#c4d7d7] bg-white px-3.5 text-[#10292b] placeholder:text-[#8aa0a2] " +
  "focus-visible:border-[#008080] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/30";

const btnSecondary =
  "inline-flex h-9 items-center rounded-lg border border-[#c4d7d7] px-3 text-sm font-medium text-[#10292b] hover:bg-[#f3f9f9] " +
  "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/30";

type Form = { name: string; nameEn: string; slug: string; slugTouched: boolean; description: string; descriptionEn: string };
const blank: Form = { name: "", nameEn: "", slug: "", slugTouched: false, description: "", descriptionEn: "" };

type Raw = { id: string; name: string; slug: string; nameEn: string; description: string; descriptionEn: string } & Record<string, unknown>;

// พิมพ์ชื่อแล้วสร้าง slug ให้อัตโนมัติ (จนกว่าจะแก้ slug เอง)
const autoSlug = (f: Form): Form => (f.slugTouched ? f : { ...f, slug: slugify(f.nameEn.trim() || f.name) });

export default function GroupManager({ api, countKey, itemsHref, publicPath, t }: GroupManagerProps) {
  const fetchCategories = async (): Promise<Group[]> => {
    const res = await fetch(api);
    if (!res.ok) throw new Error("load failed");
    const raw: Raw[] = await res.json();
    return raw.map((g) => ({
      id: g.id,
      name: g.name,
      slug: g.slug ?? "",
      nameEn: g.nameEn ?? "",
      description: g.description,
      descriptionEn: g.descriptionEn ?? "",
      count: Number(g[countKey] ?? 0),
    }));
  };
  const [list, setList] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const [editing, setEditing] = useState<Group | "new" | null>(null);
  const [form, setForm] = useState<Form>(blank);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  async function load() {
    try {
      setList(await fetchCategories());
    } catch {
      setNotice({ ok: false, text: `โหลด${t.group}ไม่สำเร็จ` });
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    fetchCategories()
      .then(setList)
      .catch(() => setNotice({ ok: false, text: `โหลด${t.group}ไม่สำเร็จ` }))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- โหลดครั้งเดียวตอนเปิดหน้า
  }, []);

  function openNew() {
    setForm(blank);
    setFormError("");
    setEditing("new");
  }
  function openEdit(c: Group) {
    setForm({ name: c.name, nameEn: c.nameEn, slug: c.slug, slugTouched: true, description: c.description, descriptionEn: c.descriptionEn });
    setFormError("");
    setEditing(c);
  }
  function closeDialog() {
    if (!saving) setEditing(null);
  }

  useEffect(() => {
    if (!editing) return;
    nameRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !saving && setEditing(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editing, saving]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return setFormError(`กรุณากรอกชื่อ${t.group}`);
    const nameEn = form.nameEn.trim();
    const description = form.description.trim();
    const descriptionEn = form.descriptionEn.trim();
    if (name.length > 60 || nameEn.length > 60) return setFormError("ชื่อกลุ่มยาวเกิน 60 ตัวอักษร");
    if (description.length > 300 || descriptionEn.length > 300)
      return setFormError("คำอธิบายยาวเกิน 300 ตัวอักษร");
    const slug = form.slug.trim().toLowerCase();
    const check = { data: { name, nameEn, slug, description, descriptionEn } };
    setSaving(true);
    try {
      const isNew = editing === "new";
      const res = await fetch(
        isNew ? api : `${api}/${(editing as Group).id}`,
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
      setNotice({ ok: true, text: isNew ? `เพิ่มกลุ่ม ${check.data.name} แล้ว` : "บันทึกการเปลี่ยนแปลงแล้ว" });
    } catch {
      setFormError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองอีกครั้ง");
    } finally {
      setSaving(false);
    }
  }

  async function remove(c: Group) {
    const extra = c.count
      ? ` ${t.item} ${c.count} ${t.unit}ในกลุ่มนี้จะกลายเป็น "ไม่มีกลุ่ม" (${t.item}ไม่ถูกลบ)`
      : "";
    if (!window.confirm(`ลบกลุ่ม ${c.name}?${extra}`)) return;
    setSaving(true);
    try {
      const res = await fetch(`${api}/${c.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setFormError(data.message ?? "ลบไม่สำเร็จ");
      await load();
      setEditing(null);
      setNotice({ ok: true, text: `ลบกลุ่ม ${c.name} แล้ว` });
    } catch {
      setFormError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองอีกครั้ง");
    } finally {
      setSaving(false);
    }
  }

  const total = list.reduce((a, c) => a + c.count, 0);

  return (
    <main className={`${plex.className} min-h-dvh text-[#10292b]`}>
      <div className="mx-auto max-w-6xl px-5 pb-16 pt-8 md:px-8 md:pt-10">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold">{t.title}</h1>
            <p className="mt-2 text-[#53696b]">
              {loading ? "กำลังโหลด..." : `ทั้งหมด ${list.length} กลุ่ม มี${t.item}อยู่ในกลุ่ม ${total} ${t.unit}`}
            </p>
          </div>
          <button
            type="button"
            onClick={openNew}
            className="h-11 rounded-lg bg-[#008080] px-5 font-semibold text-white hover:bg-[#006666] shadow-[0_6px_16px_-8px_rgba(0,128,128,0.7)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/40"
          >
            เพิ่ม{t.group}
          </button>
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

        <div className="overflow-x-auto rounded-2xl border border-[#d4e3e3] bg-white shadow-[0_1px_3px_rgba(16,41,43,0.06)]">
          <table className="w-full min-w-[40rem] text-left">
            <thead>
              <tr className="border-b border-[#d4e3e3] bg-[#f6fbfb] text-sm text-[#53696b]">
                <th scope="col" className="px-4 py-3 font-medium">{t.group}</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">จำนวน{t.item}</th>
                <th scope="col" className="px-4 py-3"><span className="sr-only">จัดการ</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e3eded]">
              {list.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium">
                      {c.name}
                      {c.nameEn ? (
                        <span className="font-normal text-[#53696b]"> · {c.nameEn}</span>
                      ) : (
                        <span className="text-sm font-normal text-[#7a5300]"> · ยังไม่มีภาษาอังกฤษ</span>
                      )}
                    </p>
                    {c.description && <p className="text-sm text-[#53696b]">{c.description}</p>}
                    <p className="text-sm text-[#53696b]">/{c.slug}</p>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{c.count.toLocaleString("th-TH")}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      {publicPath && (
                        <a href={`${publicPath}/${c.slug}`} target="_blank" rel="noreferrer" className={btnSecondary}>
                          ดูบนเว็บ ↗
                        </a>
                      )}
                      <Link href={itemsHref(c.id)} className={btnSecondary}>
                        ดู{t.item}
                      </Link>
                      <button type="button" onClick={() => openEdit(c)} className={btnSecondary}>
                        แก้ไข
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && list.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-4 py-12 text-center text-[#53696b]">
                    <p>ยังไม่มี{t.group}</p>
                    <button type="button" onClick={openNew} className="mt-2 text-sm font-medium text-[#008080] hover:underline">
                      เพิ่มกลุ่มแรก
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 grid place-items-center p-4">
          <button type="button" aria-label="ปิดหน้าต่าง" onClick={closeDialog} className="absolute inset-0 bg-black/50" />
          <form
            onSubmit={submit}
            noValidate
            role="dialog"
            aria-modal="true"
            aria-labelledby="cat-title"
            className={`${plex.className} relative w-full max-w-2xl rounded-lg bg-white text-[#10292b]`}
          >
            <div className="border-b border-[#d4e3e3] px-6 py-4">
              <h2 id="cat-title" className="text-xl font-semibold">
                {editing === "new" ? `เพิ่ม${t.group}` : `แก้ไข${t.group}`}
              </h2>
            </div>
            <div className="grid gap-5 px-6 py-6">
              {formError && (
                <div role="alert" className="rounded-lg border border-[#f2b8b5] bg-[#fdecea] px-3.5 py-3 text-sm text-[#b3261e]">
                  {formError}
                </div>
              )}
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="flex flex-col">
                  <label htmlFor="c-name" className="mb-1.5 text-sm font-medium">ชื่อกลุ่ม (ไทย)</label>
                  <input
                    id="c-name"
                    ref={nameRef}
                    className={inputCls}
                    value={form.name}
                    onChange={(e) => {
                      setForm(autoSlug({ ...form, name: e.target.value }));
                      setFormError("");
                    }}
                  />
                </div>
                <div className="flex flex-col">
                  <label htmlFor="c-name-en" className="mb-1.5 text-sm font-medium">ชื่อกลุ่ม (English)</label>
                  <input
                    id="c-name-en"
                    lang="en"
                    className={inputCls}
                    placeholder="ว่างไว้ = แสดงชื่อภาษาไทย"
                    value={form.nameEn}
                    onChange={(e) => {
                      setForm(autoSlug({ ...form, nameEn: e.target.value }));
                      setFormError("");
                    }}
                  />
                </div>
                <div className="flex flex-col sm:col-span-2">
                  <label htmlFor="c-slug" className="mb-1.5 text-sm font-medium">ลิงก์ (slug)</label>
                  <input
                    id="c-slug"
                    lang="en"
                    className={inputCls}
                    value={form.slug}
                    placeholder="สร้างจากชื่ออัตโนมัติ"
                    aria-describedby="c-slug-hint"
                    onChange={(e) => {
                      setForm({ ...form, slug: e.target.value, slugTouched: true });
                      setFormError("");
                    }}
                  />
                  <p id="c-slug-hint" className="mt-1.5 text-sm text-[#53696b]">
                    {publicPath ? `ลิงก์บนเว็บ: ${publicPath}/${form.slug || "…"} · ` : ""}
                    {SLUG_HINT}
                  </p>
                </div>
                <div className="flex flex-col">
                  <label htmlFor="c-desc" className="mb-1.5 text-sm font-medium">คำอธิบาย (ไทย, ไม่บังคับ)</label>
                  <textarea
                    id="c-desc"
                    rows={3}
                    className={`${inputCls} h-auto py-2.5`}
                    value={form.description}
                    onChange={(e) => {
                      setForm({ ...form, description: e.target.value });
                      setFormError("");
                    }}
                  />
                </div>
                <div className="flex flex-col">
                  <label htmlFor="c-desc-en" className="mb-1.5 text-sm font-medium">คำอธิบาย (English)</label>
                  <textarea
                    id="c-desc-en"
                    lang="en"
                    rows={3}
                    className={`${inputCls} h-auto py-2.5`}
                    value={form.descriptionEn}
                    onChange={(e) => {
                      setForm({ ...form, descriptionEn: e.target.value });
                      setFormError("");
                    }}
                  />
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
                  ลบกลุ่ม
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={closeDialog}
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
                  {saving ? "กำลังบันทึก..." : "บันทึก"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
