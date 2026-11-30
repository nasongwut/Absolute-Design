"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { IBM_Plex_Sans_Thai } from "next/font/google";
import { MAX_IMAGE_BYTES } from "@/lib/products";
import { LOCALE_LABEL, LOCALES, type Locale } from "@/lib/i18n";
import {
  CONTENT_STATUS,
  parseContentInput,
  slugify,
  type Content,
  type ContentCategoryWithCount,
  type ContentStatus,
} from "@/lib/contents";

const plex = IBM_Plex_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600"],
});

type Form = {
  title: string;
  titleEn: string;
  excerptEn: string;
  bodyEn: string;
  slug: string;
  slugTouched: boolean; // แก้ slug เองแล้ว = ไม่สร้างจากหัวข้ออัตโนมัติอีก
  categoryId: string;
  excerpt: string;
  body: string;
  coverUrl: string;
  status: ContentStatus;
};

const blank: Form = {
  title: "",
  titleEn: "",
  excerptEn: "",
  bodyEn: "",
  slug: "",
  slugTouched: false,
  categoryId: "",
  excerpt: "",
  body: "",
  coverUrl: "",
  status: "draft",
};

const inputCls =
  "h-11 w-full rounded-md border border-[#c9d2d9] bg-white px-3.5 text-[#15222c] placeholder:text-[#8a98a3] " +
  "focus-visible:border-[#1d5fbf] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/30";

const btnSecondary =
  "h-9 rounded-md border border-[#c9d2d9] px-3 text-sm font-medium text-[#15222c] hover:bg-[#f7f9fa] " +
  "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/30";

const fmtDate = new Intl.DateTimeFormat("th-TH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Bangkok",
});

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("load failed");
  return res.json();
}

const fetchAll = () =>
  Promise.all([
    getJson<Content[]>("/api/admin/contents"),
    getJson<ContentCategoryWithCount[]>("/api/admin/content-categories"),
  ]);

export default function ContentsManager() {
  const params = useSearchParams();
  const [contents, setContents] = useState<Content[]>([]);
  const [categories, setCategories] = useState<ContentCategoryWithCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // ค่าเริ่มต้นของตัวกรองอ่านจาก URL ได้ เช่น ?category=<id>
  const [q, setQ] = useState("");
  const [catFilter, setCatFilter] = useState(() => params.get("category") ?? "all");
  const [statusFilter, setStatusFilter] = useState<"all" | ContentStatus>("all");

  const [editing, setEditing] = useState<Content | "new" | null>(null);
  const [form, setForm] = useState<Form>(blank);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const [lang, setLang] = useState<Locale>("th"); // แท็บภาษาที่กำลังแก้ในลิ้นชัก

  async function load() {
    try {
      const [c, cats] = await fetchAll();
      setContents(c);
      setCategories(cats);
    } catch {
      setNotice({ ok: false, text: "โหลดรายการเนื้อหาไม่สำเร็จ" });
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    fetchAll()
      .then(([c, cats]) => {
        setContents(c);
        setCategories(cats);
      })
      .catch(() => setNotice({ ok: false, text: "โหลดรายการเนื้อหาไม่สำเร็จ" }))
      .finally(() => setLoading(false));
  }, []);

  const catName = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return contents.filter(
      (c) =>
        (!s || c.title.toLowerCase().includes(s) || c.titleEn.toLowerCase().includes(s) || c.slug.includes(s)) &&
        (catFilter === "all" || (catFilter === "none" ? !c.categoryId : c.categoryId === catFilter)) &&
        (statusFilter === "all" || c.status === statusFilter)
    );
  }, [contents, q, catFilter, statusFilter]);

  const filtering = q || catFilter !== "all" || statusFilter !== "all";
  const clearFilters = () => {
    setQ("");
    setCatFilter("all");
    setStatusFilter("all");
  };
  const publishedCount = contents.filter((c) => c.status === "published").length;

  // ---- ลิ้นชักเขียน/แก้ไข ----
  function openNew() {
    setForm({ ...blank, categoryId: catFilter !== "all" && catFilter !== "none" ? catFilter : "" });
    setFormError("");
    setLang("th");
    setEditing("new");
  }
  function openEdit(c: Content) {
    setForm({
      title: c.title,
      titleEn: c.titleEn,
      excerptEn: c.excerptEn,
      bodyEn: c.bodyEn,
      slug: c.slug,
      slugTouched: true,
      categoryId: c.categoryId ?? "",
      excerpt: c.excerpt,
      body: c.body,
      coverUrl: c.coverUrl,
      status: c.status,
    });
    setFormError("");
    setLang("th");
    setEditing(c);
  }
  function closeDrawer() {
    if (!saving) setEditing(null);
  }

  useEffect(() => {
    if (!editing) return;
    titleRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !saving && setEditing(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editing, saving]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setFormError("");
  };

  // ลิงก์สร้างจากหัวข้ออังกฤษถ้ามี (อ่านง่ายกว่าใน URL) ไม่งั้นใช้หัวข้อไทย
  function onTitle(key: "title" | "titleEn", value: string) {
    setForm((f) => {
      const next = { ...f, [key]: value };
      return { ...next, slug: f.slugTouched ? f.slug : slugify(next.titleEn.trim() || next.title) };
    });
    setFormError("");
  }

  function onCover(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type))
      return setFormError("รองรับไฟล์รูป PNG, JPG หรือ WebP");
    if (file.size > MAX_IMAGE_BYTES) return setFormError("ไฟล์รูปต้องไม่เกิน 1 MB");
    const reader = new FileReader();
    reader.onload = () => set("coverUrl", String(reader.result));
    reader.readAsDataURL(file);
  }

  async function save(status: ContentStatus) {
    const check = parseContentInput({ ...form, status });
    if (!check.ok) return setFormError(check.message);

    setSaving(true);
    try {
      const isNew = editing === "new";
      const res = await fetch(
        isNew ? "/api/admin/contents" : `/api/admin/contents/${(editing as Content).id}`,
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
      setNotice({
        ok: true,
        text: status === "published" ? `เผยแพร่ "${check.data.title}" แล้ว` : `บันทึก "${check.data.title}" เป็นฉบับร่างแล้ว`,
      });
    } catch {
      setFormError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองอีกครั้ง");
    } finally {
      setSaving(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    save(form.status);
  }

  async function remove(c: Content) {
    if (!window.confirm(`ลบเนื้อหา "${c.title}"? การลบย้อนกลับไม่ได้`)) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/contents/${c.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setFormError(data.message ?? "ลบไม่สำเร็จ");
      await load();
      setEditing(null);
      setNotice({ ok: true, text: `ลบ "${c.title}" แล้ว` });
    } catch {
      setFormError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองอีกครั้ง");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className={`${plex.className} min-h-dvh text-[#15222c]`}>
      <div className="mx-auto max-w-6xl px-5 pb-16 pt-8 md:px-8 md:pt-10">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold">รายการเนื้อหา</h1>
            <p className="mt-2 text-[#5b6b78]">
              {loading
                ? "กำลังโหลด..."
                : `เนื้อหาทั้งหมด ${contents.length} เรื่อง เผยแพร่แล้ว ${publishedCount} ฉบับร่าง ${contents.length - publishedCount}`}
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/ab-admin/contents/categories"
              className="inline-flex h-11 items-center rounded-md border border-[#c9d2d9] bg-white px-4 font-medium hover:bg-[#f7f9fa] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/30"
            >
              จัดกลุ่มเนื้อหา
            </Link>
            <button
              type="button"
              onClick={openNew}
              className="h-11 rounded-md bg-[#1d5fbf] px-5 font-semibold text-white hover:bg-[#174d9c] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/40"
            >
              เขียนเนื้อหาใหม่
            </button>
          </div>
        </header>

        {notice && (
          <div
            role="status"
            className={`mb-4 rounded-md border px-3.5 py-3 text-sm ${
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
            aria-label="ค้นหาเนื้อหา"
            placeholder="ค้นหาหัวข้อหรือลิงก์"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className={inputCls}
          />
          <select
            aria-label="กรองตามกลุ่มเนื้อหา"
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className={`${inputCls} sm:w-48`}
          >
            <option value="all">ทุกกลุ่ม</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
            <option value="none">ไม่มีกลุ่ม</option>
          </select>
          <select
            aria-label="กรองตามสถานะ"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | ContentStatus)}
            className={`${inputCls} sm:w-40`}
          >
            <option value="all">ทุกสถานะ</option>
            <option value="published">{CONTENT_STATUS.published.label}</option>
            <option value="draft">{CONTENT_STATUS.draft.label}</option>
          </select>
        </div>

        {/* ตารางเนื้อหา */}
        <div className="overflow-x-auto rounded-lg border border-[#d5dce1] bg-white">
          <table className="w-full min-w-[48rem] text-left">
            <thead>
              <tr className="border-b border-[#d5dce1] text-sm text-[#5b6b78]">
                <th scope="col" className="px-4 py-3 font-medium">หัวข้อ</th>
                <th scope="col" className="px-4 py-3 font-medium">กลุ่ม</th>
                <th scope="col" className="px-4 py-3 font-medium">สถานะ</th>
                <th scope="col" className="px-4 py-3 font-medium">แก้ไขล่าสุด</th>
                <th scope="col" className="px-4 py-3"><span className="sr-only">จัดการ</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e6ebee]">
              {filtered.map((c) => (
                <tr key={c.id}>
                  <td className="max-w-md px-4 py-3">
                    <p className="truncate font-medium">{c.title}</p>
                    {c.titleEn ? (
                      <p className="truncate text-sm text-[#5b6b78]" lang="en">EN: {c.titleEn}</p>
                    ) : (
                      <p className="text-sm text-[#7a5300]">ยังไม่มีภาษาอังกฤษ</p>
                    )}
                    <p className="truncate text-sm text-[#5b6b78]">/{c.slug}</p>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {c.categoryId ? catName.get(c.categoryId) ?? "–" : <span className="text-[#8a98a3]">ไม่มีกลุ่ม</span>}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-block rounded px-2 py-0.5 text-sm ${CONTENT_STATUS[c.status].cls}`}>
                      {CONTENT_STATUS[c.status].label}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-[#5b6b78]">{fmtDate.format(new Date(c.updatedAt))}</td>
                  <td className="px-4 py-3 text-right">
                    {c.status === "published" && (
                      <a href={`/th/news/${c.slug}`} target="_blank" rel="noreferrer" className={`${btnSecondary} inline-flex items-center mr-2`} aria-label={`ดูบนเว็บ: ${c.title}`}>
                        ดู ↗
                      </a>
                    )}
                    <button type="button" onClick={() => openEdit(c)} className={btnSecondary}>
                      แก้ไข
                    </button>
                  </td>
                </tr>
              ))}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-[#5b6b78]">
                    <p>{filtering ? "ไม่พบเนื้อหาที่ตรงกับตัวกรอง" : "ยังไม่มีเนื้อหา"}</p>
                    {filtering ? (
                      <button type="button" onClick={clearFilters} className="mt-2 text-sm font-medium text-[#1d5fbf] hover:underline">
                        ล้างตัวกรอง
                      </button>
                    ) : (
                      <button type="button" onClick={openNew} className="mt-2 text-sm font-medium text-[#1d5fbf] hover:underline">
                        เขียนเนื้อหาแรก
                      </button>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ลิ้นชักเขียน/แก้ไขเนื้อหา */}
      {editing && (
        <div className="fixed inset-0 z-50">
          <button type="button" aria-label="ปิดหน้าต่าง" onClick={closeDrawer} className="absolute inset-0 bg-black/50" />
          <form
            onSubmit={submit}
            noValidate
            role="dialog"
            aria-modal="true"
            aria-labelledby="drawer-title"
            className={`${plex.className} absolute inset-y-0 right-0 flex w-full max-w-3xl flex-col bg-white text-[#15222c]`}
          >
            <div className="flex items-center justify-between border-b border-[#d5dce1] px-6 py-4">
              <div className="flex items-center gap-3">
                <h2 id="drawer-title" className="text-xl font-semibold">
                  {editing === "new" ? "เขียนเนื้อหาใหม่" : "แก้ไขเนื้อหา"}
                </h2>
                {editing !== "new" && (
                  <span className={`rounded px-2 py-0.5 text-sm ${CONTENT_STATUS[editing.status].cls}`}>
                    {CONTENT_STATUS[editing.status].label}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                className="h-9 rounded-md px-3 text-sm text-[#5b6b78] hover:bg-[#f1f4f6] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/30"
              >
                ปิด
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-6">
              {formError && (
                <div role="alert" className="mb-5 rounded-md border border-[#f2b8b5] bg-[#fdecea] px-3.5 py-3 text-sm text-[#b3261e]">
                  {formError}
                </div>
              )}

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="flex flex-col">
                  <label htmlFor="c-slug" className="mb-1.5 text-sm font-medium">ลิงก์ (slug)</label>
                  <input
                    id="c-slug"
                    className={inputCls}
                    placeholder="เช่น summer-sale-2026"
                    value={form.slug}
                    onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value, slugTouched: true }))}
                    aria-describedby="c-slug-hint"
                  />
                  <p id="c-slug-hint" className="mt-1.5 text-sm text-[#5b6b78]">
                    ลิงก์บนเว็บ: /th/news/{form.slug || "…"} (ใช้ร่วมกันทั้ง 2 ภาษา) · สร้างจากหัวข้ออัตโนมัติ แก้เองได้ · แสดงบนเว็บเมื่อสถานะ “เผยแพร่”
                  </p>
                </div>
                <div className="flex flex-col">
                  <label htmlFor="c-cat" className="mb-1.5 text-sm font-medium">กลุ่มเนื้อหา</label>
                  <select id="c-cat" className={inputCls} value={form.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
                    <option value="">ไม่มีกลุ่ม</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* แท็บภาษา: หัวข้อ คำโปรย และเนื้อหา แยกกันแต่ละภาษา */}
              <div role="tablist" aria-label="ภาษา" className="mt-8 flex gap-1 border-b border-[#d5dce1]">
                {LOCALES.map((l) => {
                  const filled = l === "th" ? form.title.trim() : form.titleEn.trim();
                  return (
                    <button
                      key={l}
                      type="button"
                      role="tab"
                      id={`tab-${l}`}
                      aria-selected={lang === l}
                      aria-controls="lang-panel"
                      onClick={() => setLang(l)}
                      className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/30 ${
                        lang === l ? "border-[#1d5fbf] text-[#1d5fbf]" : "border-transparent text-[#5b6b78] hover:text-[#15222c]"
                      }`}
                    >
                      {LOCALE_LABEL[l]}
                      {!filled && <span className="ml-1.5 text-xs font-normal text-[#7a5300]">ยังไม่มี</span>}
                    </button>
                  );
                })}
              </div>

              <div id="lang-panel" role="tabpanel" aria-labelledby={`tab-${lang}`} lang={lang} className="grid gap-5 pt-5">
                {lang === "en" && (
                  <p className="rounded-md bg-[#e9eef2] px-3.5 py-2.5 text-sm text-[#44535f]">
                    ไม่บังคับ ถ้าเว้นว่าง หน้าเว็บภาษาอังกฤษจะแสดงเนื้อหาภาษาไทยแทน
                  </p>
                )}
                <div className="flex flex-col">
                  <label htmlFor="c-title" className="mb-1.5 text-sm font-medium">
                    หัวข้อ ({LOCALE_LABEL[lang]})
                  </label>
                  <input
                    id="c-title"
                    ref={lang === "th" ? titleRef : undefined}
                    className={inputCls}
                    value={lang === "th" ? form.title : form.titleEn}
                    onChange={(e) => onTitle(lang === "th" ? "title" : "titleEn", e.target.value)}
                  />
                </div>
                <div className="flex flex-col">
                  <label htmlFor="c-excerpt" className="mb-1.5 text-sm font-medium">คำโปรย (ไม่บังคับ)</label>
                  <textarea
                    id="c-excerpt"
                    rows={2}
                    maxLength={300}
                    className={`${inputCls} h-auto py-2.5`}
                    value={lang === "th" ? form.excerpt : form.excerptEn}
                    onChange={(e) => set(lang === "th" ? "excerpt" : "excerptEn", e.target.value)}
                  />
                  <p className="mt-1.5 text-right text-sm tabular-nums text-[#5b6b78]">
                    {(lang === "th" ? form.excerpt : form.excerptEn).length}/300
                  </p>
                </div>
                <div className="flex flex-col">
                  <label htmlFor="c-body" className="mb-1.5 text-sm font-medium">เนื้อหา</label>
                  <textarea
                    id="c-body"
                    rows={14}
                    className={`${inputCls} h-auto py-2.5 leading-7`}
                    value={lang === "th" ? form.body : form.bodyEn}
                    onChange={(e) => set(lang === "th" ? "body" : "bodyEn", e.target.value)}
                  />
                </div>
              </div>

              <div className="mt-8 border-t border-[#d5dce1] pt-6">
                <h3 className="mb-3 text-sm font-medium">รูปปก</h3>
                <div className="flex flex-wrap items-start gap-4">
                  {form.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- พรีวิวรูปที่เลือก
                    <img src={form.coverUrl} alt="ตัวอย่างรูปปก" className="h-28 w-48 rounded-lg border border-[#d5dce1] object-cover" />
                  ) : (
                    <div className="grid h-28 w-48 place-items-center rounded-lg border border-dashed border-[#c9d2d9] text-sm text-[#8a98a3]">
                      ไม่มีรูปปก
                    </div>
                  )}
                  <div className="flex min-w-[14rem] flex-1 flex-col gap-2">
                    <div className="flex gap-2">
                      <label className={`${btnSecondary} inline-flex cursor-pointer items-center`}>
                        อัปโหลดรูป
                        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={onCover} className="sr-only" />
                      </label>
                      {form.coverUrl && (
                        <button type="button" onClick={() => set("coverUrl", "")} className={btnSecondary}>
                          ลบรูป
                        </button>
                      )}
                    </div>
                    <label htmlFor="c-cover" className="text-sm text-[#5b6b78]">หรือวางลิงก์รูป</label>
                    <input
                      id="c-cover"
                      type="url"
                      placeholder="https://"
                      className={inputCls}
                      value={form.coverUrl.startsWith("data:") ? "" : form.coverUrl}
                      onChange={(e) => set("coverUrl", e.target.value)}
                    />
                    <p className="text-sm text-[#5b6b78]">PNG, JPG หรือ WebP ไม่เกิน 1 MB</p>
                  </div>
                </div>
              </div>

              {editing !== "new" && editing.publishedAt && (
                <p className="mt-6 text-sm text-[#5b6b78]">
                  เผยแพร่เมื่อ {fmtDate.format(new Date(editing.publishedAt))}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#d5dce1] px-6 py-4">
              {editing !== "new" ? (
                <button
                  type="button"
                  onClick={() => remove(editing)}
                  disabled={saving}
                  className="h-11 rounded-md px-4 text-[#b3261e] hover:bg-[#fdecea] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#b3261e]/25 disabled:opacity-50"
                >
                  ลบเนื้อหา
                </button>
              ) : (
                <span />
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={closeDrawer}
                  disabled={saving}
                  className="h-11 rounded-md border border-[#c9d2d9] px-5 font-medium hover:bg-[#f7f9fa] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/30 disabled:opacity-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={() => save("draft")}
                  disabled={saving}
                  className="h-11 rounded-md border border-[#c9d2d9] px-5 font-medium hover:bg-[#f7f9fa] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/30 disabled:opacity-50"
                >
                  {editing !== "new" && editing.status === "published" ? "เลิกเผยแพร่" : "บันทึกฉบับร่าง"}
                </button>
                <button
                  type="button"
                  onClick={() => save("published")}
                  disabled={saving}
                  className="h-11 rounded-md bg-[#1d5fbf] px-6 font-semibold text-white hover:bg-[#174d9c] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/40 disabled:cursor-not-allowed disabled:bg-[#9fb4d3]"
                >
                  {saving ? "กำลังบันทึก..." : editing !== "new" && editing.status === "published" ? "บันทึกการแก้ไข" : "เผยแพร่"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
