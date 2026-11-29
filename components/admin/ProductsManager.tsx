"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { IBM_Plex_Sans_Thai } from "next/font/google";
import {
  MAX_IMAGE_BYTES,
  STOCK_LABEL,
  baht,
  parseProductInput,
  stockState,
  type CategoryWithCount,
  type Product,
  type StockState,
} from "@/lib/products";

const plex = IBM_Plex_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600"],
});

type Form = {
  name: string;
  sku: string;
  categoryId: string;
  price: string;
  stock: string;
  lowStockAt: string;
  description: string;
  imageUrl: string;
  isActive: boolean;
};

const blank: Form = {
  name: "",
  sku: "",
  categoryId: "",
  price: "",
  stock: "0",
  lowStockAt: "5",
  description: "",
  imageUrl: "",
  isActive: true,
};

type StockFilter = "all" | StockState;
type StatusFilter = "all" | "active" | "hidden";

const stockBadge: Record<StockState, string> = {
  ok: "bg-[#ddf3e5] text-[#1b6e3c]",
  low: "bg-[#fff4d6] text-[#7a5300]",
  out: "bg-[#fdecea] text-[#b3261e]",
};

const inputCls =
  "h-11 w-full rounded-md border border-[#c9d2d9] bg-white px-3.5 text-[#15222c] placeholder:text-[#8a98a3] " +
  "focus-visible:border-[#1d5fbf] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/30";

const btnSecondary =
  "h-9 rounded-md border border-[#c9d2d9] px-3 text-sm font-medium text-[#15222c] hover:bg-[#f7f9fa] " +
  "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/30";

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("load failed");
  return res.json();
}

function Thumb({ src, name }: { src: string; name: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- รูปอาจเป็น data URL หรือโดเมนใดก็ได้
    <img src={src} alt="" className="h-11 w-11 shrink-0 rounded-md border border-[#e6ebee] object-cover" />
  ) : (
    <span
      aria-hidden="true"
      className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-[#dfe7ee] font-semibold text-[#0f2a3a]"
    >
      {name.trim().charAt(0)}
    </span>
  );
}

export default function ProductsManager() {
  const params = useSearchParams();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategoryWithCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // ค่าเริ่มต้นของตัวกรองอ่านจาก URL ได้ เช่น ?stock=low หรือ ?category=<id>
  const [q, setQ] = useState("");
  const [catFilter, setCatFilter] = useState(() => params.get("category") ?? "all");
  const [stockFilter, setStockFilter] = useState<StockFilter>(() => {
    const s = params.get("stock");
    return s === "ok" || s === "low" || s === "out" ? s : "all";
  });
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [form, setForm] = useState<Form>(blank);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  const loadError = { ok: false, text: "โหลดรายการสินค้าไม่สำเร็จ" };
  const fetchAll = () =>
    Promise.all([
      getJson<Product[]>("/api/admin/products"),
      getJson<CategoryWithCount[]>("/api/admin/categories"),
    ]);

  async function load() {
    try {
      const [p, c] = await fetchAll();
      setProducts(p);
      setCategories(c);
    } catch {
      setNotice(loadError);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    Promise.all([
      getJson<Product[]>("/api/admin/products"),
      getJson<CategoryWithCount[]>("/api/admin/categories"),
    ])
      .then(([p, c]) => {
        setProducts(p);
        setCategories(c);
      })
      .catch(() => setNotice({ ok: false, text: "โหลดรายการสินค้าไม่สำเร็จ" }))
      .finally(() => setLoading(false));
  }, []);

  const catName = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return products.filter(
      (p) =>
        (!s || p.name.toLowerCase().includes(s) || p.sku.toLowerCase().includes(s)) &&
        (catFilter === "all" ||
          (catFilter === "none" ? !p.categoryId : p.categoryId === catFilter)) &&
        (stockFilter === "all" || stockState(p) === stockFilter) &&
        (statusFilter === "all" || (statusFilter === "active") === p.isActive)
    );
  }, [products, q, catFilter, stockFilter, statusFilter]);

  const filtering = q || catFilter !== "all" || stockFilter !== "all" || statusFilter !== "all";
  const clearFilters = () => {
    setQ("");
    setCatFilter("all");
    setStockFilter("all");
    setStatusFilter("all");
  };

  const counts = useMemo(
    () => ({
      low: products.filter((p) => stockState(p) === "low").length,
      out: products.filter((p) => stockState(p) === "out").length,
      hidden: products.filter((p) => !p.isActive).length,
    }),
    [products]
  );

  // ---- ลิ้นชักเพิ่ม/แก้ไข ----
  function openNew() {
    setForm({ ...blank, categoryId: catFilter !== "all" && catFilter !== "none" ? catFilter : "" });
    setFormError("");
    setEditing("new");
  }
  function openEdit(p: Product) {
    setForm({
      name: p.name,
      sku: p.sku,
      categoryId: p.categoryId ?? "",
      price: String(p.price),
      stock: String(p.stock),
      lowStockAt: String(p.lowStockAt),
      description: p.description,
      imageUrl: p.imageUrl,
      isActive: p.isActive,
    });
    setFormError("");
    setEditing(p);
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
    setForm((f) => ({ ...f, [key]: value }));
    setFormError("");
  };

  function onImage(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type))
      return setFormError("รองรับไฟล์รูป PNG, JPG หรือ WebP");
    if (file.size > MAX_IMAGE_BYTES) return setFormError("ไฟล์รูปต้องไม่เกิน 1 MB");
    const reader = new FileReader();
    reader.onload = () => set("imageUrl", String(reader.result));
    reader.readAsDataURL(file);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const check = parseProductInput({
      ...form,
      price: form.price.trim() === "" ? "" : Number(form.price),
      stock: form.stock.trim() === "" ? "" : Number(form.stock),
      lowStockAt: form.lowStockAt.trim() === "" ? "" : Number(form.lowStockAt),
    });
    if (!check.ok) return setFormError(check.message);

    setSaving(true);
    try {
      const isNew = editing === "new";
      const res = await fetch(
        isNew ? "/api/admin/products" : `/api/admin/products/${(editing as Product).id}`,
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

  async function remove(p: Product) {
    if (!window.confirm(`ลบสินค้า ${p.name} (${p.sku})? การลบย้อนกลับไม่ได้`)) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/products/${p.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setFormError(data.message ?? "ลบไม่สำเร็จ");
      await load();
      setEditing(null);
      setNotice({ ok: true, text: `ลบ ${p.name} แล้ว` });
    } catch {
      setFormError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองอีกครั้ง");
    } finally {
      setSaving(false);
    }
  }

  // เปิด/ปิดการขายจากตารางได้ทันที
  async function toggleActive(p: Product) {
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/products/${p.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !p.isActive }),
      });
      if (!res.ok) throw new Error();
      const updated: Product = await res.json();
      setProducts((list) => list.map((x) => (x.id === p.id ? updated : x)));
    } catch {
      setNotice({ ok: false, text: `เปลี่ยนสถานะ ${p.name} ไม่สำเร็จ` });
    }
  }

  return (
    <main className={`${plex.className} min-h-dvh text-[#15222c]`}>
      <div className="mx-auto max-w-6xl px-5 pb-16 pt-8 md:px-8 md:pt-10">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold">รายการสินค้า</h1>
            <p className="mt-2 text-[#5b6b78]">
              {loading
                ? "กำลังโหลด..."
                : `สินค้าทั้งหมด ${products.length} รายการ ใกล้หมด ${counts.low} หมดสต็อก ${counts.out} ปิดการขาย ${counts.hidden}`}
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/ab-admin/products/categories"
              className="inline-flex h-11 items-center rounded-md border border-[#c9d2d9] bg-white px-4 font-medium hover:bg-[#f7f9fa] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/30"
            >
              จัดกลุ่มสินค้า
            </Link>
            <button
              type="button"
              onClick={openNew}
              className="h-11 rounded-md bg-[#1d5fbf] px-5 font-semibold text-white hover:bg-[#174d9c] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/40"
            >
              เพิ่มสินค้า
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
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto_auto]">
          <input
            type="search"
            aria-label="ค้นหาสินค้า"
            placeholder="ค้นหาชื่อสินค้าหรือ SKU"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className={`${inputCls} sm:col-span-2 lg:col-span-1`}
          />
          <select
            aria-label="กรองตามกลุ่มสินค้า"
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className={`${inputCls} lg:w-44`}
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
            aria-label="กรองตามสต็อก"
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value as StockFilter)}
            className={`${inputCls} lg:w-40`}
          >
            <option value="all">ทุกสต็อก</option>
            <option value="ok">{STOCK_LABEL.ok}</option>
            <option value="low">{STOCK_LABEL.low}</option>
            <option value="out">{STOCK_LABEL.out}</option>
          </select>
          <select
            aria-label="กรองตามสถานะการขาย"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className={`${inputCls} lg:w-40`}
          >
            <option value="all">ทุกสถานะ</option>
            <option value="active">เปิดขาย</option>
            <option value="hidden">ปิดการขาย</option>
          </select>
        </div>

        {/* ตารางสินค้า */}
        <div className="overflow-x-auto rounded-lg border border-[#d5dce1] bg-white">
          <table className="w-full min-w-[52rem] text-left">
            <thead>
              <tr className="border-b border-[#d5dce1] text-sm text-[#5b6b78]">
                <th scope="col" className="px-4 py-3 font-medium">สินค้า</th>
                <th scope="col" className="px-4 py-3 font-medium">กลุ่ม</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">ราคา</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">สต็อก</th>
                <th scope="col" className="px-4 py-3 font-medium">เปิดขาย</th>
                <th scope="col" className="px-4 py-3"><span className="sr-only">จัดการ</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e6ebee]">
              {filtered.map((p) => {
                const st = stockState(p);
                return (
                  <tr key={p.id} className={p.isActive ? "" : "text-[#6f7e8a]"}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Thumb src={p.imageUrl} name={p.name} />
                        <div className="min-w-0">
                          <p className={`truncate font-medium ${p.isActive ? "text-[#15222c]" : ""}`}>{p.name}</p>
                          <p className="truncate text-sm text-[#5b6b78]">{p.sku}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {p.categoryId ? catName.get(p.categoryId) ?? "–" : <span className="text-[#8a98a3]">ไม่มีกลุ่ม</span>}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{baht(p.price)}</td>
                    <td className="px-4 py-3 text-right">
                      <span className="tabular-nums">{p.stock.toLocaleString("th-TH")}</span>
                      {st !== "ok" && (
                        <span className={`ml-2 inline-block rounded px-2 py-0.5 text-xs ${stockBadge[st]}`}>
                          {STOCK_LABEL[st]}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          role="switch"
                          aria-label={`เปิดขาย ${p.name}`}
                          checked={p.isActive}
                          onChange={() => toggleActive(p)}
                          className="h-5 w-5 accent-[#1d5fbf]"
                        />
                        {p.isActive ? "เปิด" : "ปิด"}
                      </label>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button type="button" onClick={() => openEdit(p)} className={btnSecondary}>
                        แก้ไข
                      </button>
                    </td>
                  </tr>
                );
              })}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-[#5b6b78]">
                    <p>{filtering ? "ไม่พบสินค้าที่ตรงกับตัวกรอง" : "ยังไม่มีสินค้า"}</p>
                    {filtering ? (
                      <button type="button" onClick={clearFilters} className="mt-2 text-sm font-medium text-[#1d5fbf] hover:underline">
                        ล้างตัวกรอง
                      </button>
                    ) : (
                      <button type="button" onClick={openNew} className="mt-2 text-sm font-medium text-[#1d5fbf] hover:underline">
                        เพิ่มสินค้าชิ้นแรก
                      </button>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {!loading && filtering && filtered.length > 0 && (
          <p className="mt-3 text-sm text-[#5b6b78]">
            แสดง {filtered.length} จาก {products.length} รายการ ·{" "}
            <button type="button" onClick={clearFilters} className="font-medium text-[#1d5fbf] hover:underline">
              ล้างตัวกรอง
            </button>
          </p>
        )}
      </div>

      {/* ลิ้นชักเพิ่ม/แก้ไขสินค้า */}
      {editing && (
        <div className="fixed inset-0 z-50">
          <button type="button" aria-label="ปิดหน้าต่าง" onClick={closeDrawer} className="absolute inset-0 bg-black/50" />
          <form
            onSubmit={submit}
            noValidate
            role="dialog"
            aria-modal="true"
            aria-labelledby="drawer-title"
            className={`${plex.className} absolute inset-y-0 right-0 flex w-full max-w-2xl flex-col bg-white text-[#15222c]`}
          >
            <div className="flex items-center justify-between border-b border-[#d5dce1] px-6 py-4">
              <h2 id="drawer-title" className="text-xl font-semibold">
                {editing === "new" ? "เพิ่มสินค้า" : "แก้ไขสินค้า"}
              </h2>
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
                <div className="flex flex-col sm:col-span-2">
                  <label htmlFor="p-name" className="mb-1.5 text-sm font-medium">ชื่อสินค้า</label>
                  <input id="p-name" ref={nameRef} className={inputCls} value={form.name} onChange={(e) => set("name", e.target.value)} />
                </div>
                <div className="flex flex-col">
                  <label htmlFor="p-sku" className="mb-1.5 text-sm font-medium">รหัสสินค้า (SKU)</label>
                  <input
                    id="p-sku"
                    className={`${inputCls} uppercase`}
                    placeholder="เช่น DESK-120"
                    value={form.sku}
                    onChange={(e) => set("sku", e.target.value)}
                  />
                </div>
                <div className="flex flex-col">
                  <label htmlFor="p-cat" className="mb-1.5 text-sm font-medium">กลุ่มสินค้า</label>
                  <select id="p-cat" className={inputCls} value={form.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
                    <option value="">ไม่มีกลุ่ม</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col">
                  <label htmlFor="p-price" className="mb-1.5 text-sm font-medium">ราคา (บาท)</label>
                  <input
                    id="p-price"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    className={`${inputCls} tabular-nums`}
                    value={form.price}
                    onChange={(e) => set("price", e.target.value)}
                  />
                </div>
                <div className="flex flex-col">
                  <label htmlFor="p-stock" className="mb-1.5 text-sm font-medium">จำนวนในสต็อก</label>
                  <input
                    id="p-stock"
                    type="number"
                    inputMode="numeric"
                    min="0"
                    step="1"
                    className={`${inputCls} tabular-nums`}
                    value={form.stock}
                    onChange={(e) => set("stock", e.target.value)}
                  />
                </div>
                <div className="flex flex-col">
                  <label htmlFor="p-low" className="mb-1.5 text-sm font-medium">แจ้งเตือนใกล้หมดเมื่อเหลือ</label>
                  <input
                    id="p-low"
                    type="number"
                    inputMode="numeric"
                    min="0"
                    step="1"
                    className={`${inputCls} tabular-nums`}
                    value={form.lowStockAt}
                    onChange={(e) => set("lowStockAt", e.target.value)}
                    aria-describedby="p-low-hint"
                  />
                  <p id="p-low-hint" className="mt-1.5 text-sm text-[#5b6b78]">ชิ้นหรือน้อยกว่า</p>
                </div>
                <div className="flex flex-col justify-center">
                  <label className="inline-flex cursor-pointer items-center gap-3 sm:mt-6">
                    <input
                      type="checkbox"
                      role="switch"
                      checked={form.isActive}
                      onChange={(e) => set("isActive", e.target.checked)}
                      className="h-5 w-5 accent-[#1d5fbf]"
                    />
                    <span className="text-sm font-medium">เปิดขายสินค้านี้</span>
                  </label>
                </div>
                <div className="flex flex-col sm:col-span-2">
                  <label htmlFor="p-desc" className="mb-1.5 text-sm font-medium">รายละเอียด</label>
                  <textarea
                    id="p-desc"
                    rows={4}
                    className={`${inputCls} h-auto py-2.5`}
                    value={form.description}
                    onChange={(e) => set("description", e.target.value)}
                  />
                </div>
              </div>

              <div className="mt-8 border-t border-[#d5dce1] pt-6">
                <h3 className="mb-3 text-sm font-medium">รูปสินค้า</h3>
                <div className="flex flex-wrap items-start gap-4">
                  {form.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- พรีวิวรูปที่เลือก
                    <img src={form.imageUrl} alt="ตัวอย่างรูปสินค้า" className="h-28 w-28 rounded-lg border border-[#d5dce1] object-cover" />
                  ) : (
                    <div className="grid h-28 w-28 place-items-center rounded-lg border border-dashed border-[#c9d2d9] text-sm text-[#8a98a3]">
                      ไม่มีรูป
                    </div>
                  )}
                  <div className="flex min-w-[14rem] flex-1 flex-col gap-2">
                    <div className="flex gap-2">
                      <label className={`${btnSecondary} inline-flex cursor-pointer items-center`}>
                        อัปโหลดรูป
                        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={onImage} className="sr-only" />
                      </label>
                      {form.imageUrl && (
                        <button type="button" onClick={() => set("imageUrl", "")} className={btnSecondary}>
                          ลบรูป
                        </button>
                      )}
                    </div>
                    <label htmlFor="p-img" className="text-sm text-[#5b6b78]">หรือวางลิงก์รูป</label>
                    <input
                      id="p-img"
                      type="url"
                      placeholder="https://"
                      className={inputCls}
                      value={form.imageUrl.startsWith("data:") ? "" : form.imageUrl}
                      onChange={(e) => set("imageUrl", e.target.value)}
                    />
                    <p className="text-sm text-[#5b6b78]">PNG, JPG หรือ WebP ไม่เกิน 1 MB</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-[#d5dce1] px-6 py-4">
              {editing !== "new" ? (
                <button
                  type="button"
                  onClick={() => remove(editing)}
                  disabled={saving}
                  className="h-11 rounded-md px-4 text-[#b3261e] hover:bg-[#fdecea] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#b3261e]/25 disabled:opacity-50"
                >
                  ลบสินค้า
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={closeDrawer}
                  disabled={saving}
                  className="h-11 rounded-md border border-[#c9d2d9] px-5 font-medium hover:bg-[#f7f9fa] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/30 disabled:opacity-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-11 rounded-md bg-[#1d5fbf] px-6 font-semibold text-white hover:bg-[#174d9c] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/40 disabled:cursor-not-allowed disabled:bg-[#9fb4d3]"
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
