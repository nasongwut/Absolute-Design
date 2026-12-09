"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { SLUG_HINT, slugify } from "@/lib/slug";
import { adminFont as plex } from "@/components/admin/font";
import {
  AVAILABILITY_LABEL,
  CONDITION_LABEL,
  MAX_GALLERY,
  STOCK_LABEL,
  baht,
  parseProductInput,
  stockState,
  type CategoryWithCount,
  type Product,
  type ProductAvailability,
  type ProductCondition,
  type StockState,
} from "@/lib/products";
import type { CcProductOption } from "@/lib/stock-link";


type Form = {
  slug: string;
  slugTouched: boolean; // แก้ slug เองแล้ว = ไม่สร้างจากชื่ออัตโนมัติอีก
  name: string;
  nameEn: string;
  sku: string;
  categoryId: string;
  price: string;
  stock: string;
  ccProductId: string; // ผูก Part No. ในระบบควบคุมบริษัท ("" = กรอกสต็อกเอง)
  lowStockAt: string;
  description: string;
  descriptionEn: string;
  imageUrl: string;
  isActive: boolean;
  // หน้าเว็บ /products
  brand: string;
  condition: ProductCondition;
  conditionDetail: string;
  conditionDetailEn: string;
  availability: ProductAvailability;
  showPrice: boolean;
  priceNote: string;
  priceNoteEn: string;
  showStock: boolean;
  warrantyMonths: string;
  warrantyProvider: string;
  warrantyTerms: string;
  warrantyTermsEn: string;
  manufactureYear: string;
  gallery: string[];
  sortOrder: string;
};

const blank: Form = {
  slug: "",
  slugTouched: false,
  name: "",
  nameEn: "",
  sku: "",
  categoryId: "",
  price: "",
  stock: "0",
  ccProductId: "",
  lowStockAt: "5",
  description: "",
  descriptionEn: "",
  imageUrl: "",
  isActive: true,
  brand: "",
  condition: "new",
  conditionDetail: "",
  conditionDetailEn: "",
  availability: "enquire",
  showPrice: false,
  priceNote: "",
  priceNoteEn: "",
  showStock: false,
  warrantyMonths: "",
  warrantyProvider: "",
  warrantyTerms: "",
  warrantyTermsEn: "",
  manufactureYear: "",
  gallery: [],
  sortOrder: "0",
};

// อัปโหลดรูปไปเก็บในฐานข้อมูล (/media/<id>) แทนการฝังรูปทั้งไฟล์ในข้อมูลสินค้า
async function uploadImage(file: File): Promise<string> {
  const body = new FormData();
  body.append("file", file);
  const res = await fetch("/api/admin/media", { method: "POST", body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message ?? "อัปโหลดรูปไม่สำเร็จ");
  return data.url;
}

type StockFilter = "all" | StockState;
type StatusFilter = "all" | "active" | "hidden";

const stockBadge: Record<StockState, string> = {
  ok: "bg-[#ddf3e5] text-[#1b6e3c]",
  low: "bg-[#fff4d6] text-[#7a5300]",
  out: "bg-[#fdecea] text-[#b3261e]",
};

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

function Thumb({ src, name }: { src: string; name: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- รูปอาจเป็น data URL หรือโดเมนใดก็ได้
    <img src={src} alt="" className="h-11 w-11 shrink-0 rounded-lg border border-[#e3eded] object-cover" />
  ) : (
    <span
      aria-hidden="true"
      className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-[#dcebeb] font-semibold text-[#064f4f]"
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
  // Part No. จากระบบควบคุมบริษัท (โหลดใหม่หลังบันทึก / ลบ)
  const [ccOptions, setCcOptions] = useState<CcProductOption[] | null>(null);
  const [ccDenied, setCcDenied] = useState(false); // ไม่มีสิทธิ์ดูระบบควบคุมบริษัท (403)
  useEffect(() => {
    if (ccOptions) return;
    fetch("/api/admin/products/cc-options")
      .then((r) => {
        setCcDenied(r.status === 403);
        return r.ok ? r.json() : [];
      })
      .then((x: CcProductOption[]) => setCcOptions(x))
      .catch(() => setCcOptions([]));
  }, [ccOptions]);
  const ccById = useMemo(() => new Map((ccOptions ?? []).map((o) => [o.id, o])), [ccOptions]);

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
        (!s || p.name.toLowerCase().includes(s) || p.nameEn.toLowerCase().includes(s) || p.sku.toLowerCase().includes(s)) &&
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
      nameEn: p.nameEn,
      sku: p.sku,
      slug: p.slug,
      slugTouched: true,
      categoryId: p.categoryId ?? "",
      price: String(p.price),
      stock: String(p.stock),
      ccProductId: p.ccProductId ?? "",
      lowStockAt: String(p.lowStockAt),
      description: p.description,
      descriptionEn: p.descriptionEn,
      imageUrl: p.imageUrl,
      isActive: p.isActive,
      brand: p.brand,
      condition: p.condition,
      conditionDetail: p.conditionDetail,
      conditionDetailEn: p.conditionDetailEn,
      availability: p.availability,
      showPrice: p.showPrice,
      priceNote: p.priceNote,
      priceNoteEn: p.priceNoteEn,
      showStock: p.showStock,
      warrantyMonths: p.warrantyMonths === null ? "" : String(p.warrantyMonths),
      warrantyProvider: p.warrantyProvider,
      warrantyTerms: p.warrantyTerms,
      warrantyTermsEn: p.warrantyTermsEn,
      manufactureYear: p.manufactureYear === null ? "" : String(p.manufactureYear),
      gallery: p.gallery,
      sortOrder: String(p.sortOrder),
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
    setForm((f) => {
      const next = { ...f, [key]: value };
      // พิมพ์ชื่อแล้วสร้าง slug ให้อัตโนมัติ (จนกว่าจะแก้ slug เอง)
      if ((key === "name" || key === "nameEn") && !next.slugTouched) next.slug = slugify(next.nameEn.trim() || next.name);
      return next;
    });
    setFormError("");
  };

  const [uploading, setUploading] = useState(false);
  async function onImage(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      set("imageUrl", await uploadImage(file));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "อัปโหลดรูปไม่สำเร็จ");
    } finally {
      setUploading(false);
    }
  }
  async function onGallery(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []).slice(0, MAX_GALLERY - form.gallery.length);
    e.target.value = "";
    if (!files.length) return;
    setUploading(true);
    try {
      const urls: string[] = [];
      for (const f of files) urls.push(await uploadImage(f));
      setForm((x) => ({ ...x, gallery: [...x.gallery, ...urls].slice(0, MAX_GALLERY) }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "อัปโหลดรูปไม่สำเร็จ");
    } finally {
      setUploading(false);
    }
  }
  const moveGallery = (i: number, d: -1 | 1) =>
    setForm((x) => {
      const g = [...x.gallery];
      const j = i + d;
      if (j < 0 || j >= g.length) return x;
      [g[i], g[j]] = [g[j], g[i]];
      return { ...x, gallery: g };
    });

  async function submit(e: FormEvent) {
    e.preventDefault();
    const check = parseProductInput({
      ...form,
      price: form.price.trim() === "" ? "" : Number(form.price),
      stock: form.stock.trim() === "" ? "" : Number(form.stock),
      lowStockAt: form.lowStockAt.trim() === "" ? "" : Number(form.lowStockAt),
      warrantyMonths: form.warrantyMonths.trim() === "" ? "" : Number(form.warrantyMonths),
      manufactureYear: form.manufactureYear.trim() === "" ? "" : Number(form.manufactureYear),
      sortOrder: form.sortOrder.trim() === "" ? 0 : Number(form.sortOrder),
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
      setCcOptions(null); // โหลดสถานะการผูก Part No. ใหม่
      setEditing(null);
      // บันทึกได้แต่ไม่ได้ผูก Part No. (ไม่มีสิทธิ์ระบบควบคุมบริษัท) → API ส่ง message มาด้วย
      setNotice(
        typeof data.message === "string" && data.message
          ? { ok: true, text: data.message }
          : { ok: true, text: isNew ? `เพิ่ม ${check.data.name} แล้ว` : "บันทึกการเปลี่ยนแปลงแล้ว" }
      );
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
      setCcOptions(null);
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
    <main className={`${plex.className} min-h-dvh text-[#10292b]`}>
      <div className="mx-auto max-w-6xl px-5 pb-16 pt-8 md:px-8 md:pt-10">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold">รายการสินค้า</h1>
            <p className="mt-2 text-[#53696b]">
              {loading
                ? "กำลังโหลด..."
                : `สินค้าทั้งหมด ${products.length} รายการ ใกล้หมด ${counts.low} หมดสต็อก ${counts.out} ปิดการขาย ${counts.hidden}`}
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/ab-admin/products/categories"
              className="inline-flex h-11 items-center rounded-lg border border-[#c4d7d7] bg-white px-4 font-medium hover:bg-[#f3f9f9] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/30"
            >
              จัดกลุ่มสินค้า
            </Link>
            <button
              type="button"
              onClick={openNew}
              className="h-11 rounded-lg bg-[#008080] px-5 font-semibold text-white hover:bg-[#006666] shadow-[0_6px_16px_-8px_rgba(0,128,128,0.7)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/40"
            >
              เพิ่มสินค้า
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
        <div className="overflow-x-auto rounded-2xl border border-[#d4e3e3] bg-white shadow-[0_1px_3px_rgba(16,41,43,0.06)]">
          <table className="w-full min-w-[52rem] text-left">
            <thead>
              <tr className="border-b border-[#d4e3e3] bg-[#f6fbfb] text-sm text-[#53696b]">
                <th scope="col" className="px-4 py-3 font-medium">สินค้า</th>
                <th scope="col" className="px-4 py-3 font-medium">กลุ่ม</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">ราคา</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">สต็อก</th>
                <th scope="col" className="px-4 py-3 font-medium">เปิดขาย</th>
                <th scope="col" className="px-4 py-3"><span className="sr-only">จัดการ</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e3eded]">
              {filtered.map((p) => {
                const st = stockState(p);
                return (
                  <tr key={p.id} className={p.isActive ? "" : "text-[#667c7e]"}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Thumb src={p.imageUrl} name={p.name} />
                        <div className="min-w-0">
                          <p className={`truncate font-medium ${p.isActive ? "text-[#10292b]" : ""}`}>{p.name}</p>
                          <p className="truncate text-sm text-[#53696b]">
                          {p.sku}
                          {!p.nameEn && <span className="text-[#7a5300]"> · ยังไม่มีภาษาอังกฤษ</span>}
                        </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {p.categoryId ? catName.get(p.categoryId) ?? "–" : <span className="text-[#8aa0a2]">ไม่มีกลุ่ม</span>}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{baht(p.price)}</td>
                    <td className="px-4 py-3 text-right">
                      <span className="tabular-nums">{p.stock.toLocaleString("th-TH")}</span>
                      {p.ccProductId && (
                        <span className="ml-2 inline-block rounded bg-[#e6f4f4] px-2 py-0.5 text-xs text-[#064f4f]" title="สต็อกมาจากระบบควบคุมบริษัท">
                          🔗 {ccById.get(p.ccProductId)?.partNo ?? "เชื่อมแล้ว"}
                        </span>
                      )}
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
                          className="h-5 w-5 accent-[#008080]"
                        />
                        {p.isActive ? "เปิด" : "ปิด"}
                      </label>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {p.isActive && (
                        <a href={`/th/products/${p.slug}`} target="_blank" rel="noreferrer" className={`${btnSecondary} inline-flex items-center mr-2`} aria-label={`ดูบนเว็บ: ${p.name}`}>
                          ดู ↗
                        </a>
                      )}
                      <button type="button" onClick={() => openEdit(p)} className={btnSecondary}>
                        แก้ไข
                      </button>
                    </td>
                  </tr>
                );
              })}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-[#53696b]">
                    <p>{filtering ? "ไม่พบสินค้าที่ตรงกับตัวกรอง" : "ยังไม่มีสินค้า"}</p>
                    {filtering ? (
                      <button type="button" onClick={clearFilters} className="mt-2 text-sm font-medium text-[#008080] hover:underline">
                        ล้างตัวกรอง
                      </button>
                    ) : (
                      <button type="button" onClick={openNew} className="mt-2 text-sm font-medium text-[#008080] hover:underline">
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
          <p className="mt-3 text-sm text-[#53696b]">
            แสดง {filtered.length} จาก {products.length} รายการ ·{" "}
            <button type="button" onClick={clearFilters} className="font-medium text-[#008080] hover:underline">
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
            className={`${plex.className} absolute inset-y-0 right-0 flex w-full max-w-2xl flex-col bg-white text-[#10292b]`}
          >
            <div className="flex items-center justify-between border-b border-[#d4e3e3] px-6 py-4">
              <h2 id="drawer-title" className="text-xl font-semibold">
                {editing === "new" ? "เพิ่มสินค้า" : "แก้ไขสินค้า"}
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
                  <label htmlFor="p-name" className="mb-1.5 text-sm font-medium">ชื่อสินค้า (ไทย)</label>
                  <input id="p-name" ref={nameRef} className={inputCls} value={form.name} onChange={(e) => set("name", e.target.value)} />
                </div>
                <div className="flex flex-col">
                  <label htmlFor="p-name-en" className="mb-1.5 text-sm font-medium">ชื่อสินค้า (English)</label>
                  <input
                    id="p-name-en"
                    lang="en"
                    className={inputCls}
                    placeholder="ว่างไว้ = แสดงชื่อภาษาไทย"
                    value={form.nameEn}
                    onChange={(e) => set("nameEn", e.target.value)}
                  />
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
                  <label htmlFor="p-slug" className="mb-1.5 text-sm font-medium">ลิงก์ (slug)</label>
                  <input
                    id="p-slug"
                    lang="en"
                    className={inputCls}
                    placeholder="สร้างจากชื่ออัตโนมัติ"
                    title={SLUG_HINT}
                    value={form.slug}
                    aria-describedby="p-slug-hint"
                    onChange={(e) => {
                      setForm((f) => ({ ...f, slug: e.target.value, slugTouched: true }));
                      setFormError("");
                    }}
                  />
                  <p id="p-slug-hint" className="mt-1.5 text-sm text-[#53696b]">
                    /th/products/{form.slug || "…"}
                    <span className="sr-only"> · {SLUG_HINT}</span>
                  </p>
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
                <div className="flex flex-col sm:col-span-2">
                  <label htmlFor="p-cc" className="mb-1.5 text-sm font-medium">สต็อกจากระบบควบคุมบริษัท</label>
                  <select
                    id="p-cc"
                    className={inputCls}
                    disabled={ccDenied}
                    value={form.ccProductId}
                    onChange={(e) => {
                      const o = ccById.get(e.target.value);
                      setForm((x) => ({ ...x, ccProductId: e.target.value, stock: o ? String(o.ready) : x.stock }));
                    }}
                    aria-describedby="p-cc-hint"
                  >
                    <option value="">สร้าง Part No. ใหม่จาก SKU (อัตโนมัติ)</option>
                    {(ccOptions ?? [])
                      .filter((o) => o.publishable || o.id === form.ccProductId)
                      .map((o) => {
                        const taken = o.linkedProductId && o.linkedProductId !== (editing === "new" ? "" : editing?.id);
                        return (
                          <option key={o.id} value={o.id} disabled={!!taken}>
                            {o.partNo} — พร้อมขาย {o.ready} · {o.description.slice(0, 50)}
                            {taken ? " · ผูกกับสินค้าอื่นแล้ว" : ""}
                            {!o.publishable ? " · เผยแพร่ไม่ได้" : ""}
                          </option>
                        );
                      })}
                  </select>
                  <p id="p-cc-hint" className="mt-1.5 text-sm text-[#53696b]">
                    {ccOptions === null
                      ? "กำลังโหลด Part No. ..."
                      : ccDenied
                      ? "ไม่มีสิทธิ์ดูระบบควบคุมบริษัท — เลือก/เปลี่ยน Part No. ไม่ได้ (บันทึกสินค้าได้ตามปกติ)"
                      : `สินค้าบนเว็บกับระบบควบคุมบริษัทเป็นข้อมูลชุดเดียวกัน — สต็อกบนเว็บ = "พร้อมขาย" แก้ที่ ระบบควบคุมบริษัท › สินค้าและสต็อก · ไม่เลือก = ผูกกับ Part No. ที่ตรงกับ SKU หรือสร้างใหม่ (จำนวนที่กรอกเป็นคงเหลือเริ่มต้น)`}
                  </p>
                </div>
                <div className="flex flex-col">
                  <label htmlFor="p-stock" className="mb-1.5 text-sm font-medium">จำนวนในสต็อก</label>
                  <input
                    id="p-stock"
                    type="number"
                    inputMode="numeric"
                    min="0"
                    step="1"
                    className={`${inputCls} tabular-nums disabled:bg-[#f3f7f7] disabled:text-[#53696b]`}
                    value={form.stock}
                    disabled={!!form.ccProductId}
                    onChange={(e) => set("stock", e.target.value)}
                  />
                  <p className="mt-1.5 text-sm text-[#53696b]">{form.ccProductId ? "ดึงจากระบบควบคุมบริษัท" : "จำนวนเริ่มต้น (ต่อไปแก้ที่ระบบควบคุมบริษัท)"}</p>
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
                  <p id="p-low-hint" className="mt-1.5 text-sm text-[#53696b]">ชิ้นหรือน้อยกว่า</p>
                </div>
                <div className="flex flex-col justify-center">
                  <label className="inline-flex cursor-pointer items-center gap-3 sm:mt-6">
                    <input
                      type="checkbox"
                      role="switch"
                      checked={form.isActive}
                      onChange={(e) => set("isActive", e.target.checked)}
                      className="h-5 w-5 accent-[#008080]"
                    />
                    <span className="text-sm font-medium">เปิดขายสินค้านี้</span>
                  </label>
                </div>
                <div className="flex flex-col sm:col-span-2">
                  <label htmlFor="p-desc" className="mb-1.5 text-sm font-medium">รายละเอียด (ไทย)</label>
                  <textarea
                    id="p-desc"
                    rows={4}
                    className={`${inputCls} h-auto py-2.5`}
                    value={form.description}
                    onChange={(e) => set("description", e.target.value)}
                  />
                </div>
                <div className="flex flex-col sm:col-span-2">
                  <label htmlFor="p-desc-en" className="mb-1.5 text-sm font-medium">รายละเอียด (English)</label>
                  <textarea
                    id="p-desc-en"
                    lang="en"
                    rows={4}
                    className={`${inputCls} h-auto py-2.5`}
                    value={form.descriptionEn}
                    onChange={(e) => set("descriptionEn", e.target.value)}
                  />
                </div>
              </div>

              <div className="mt-8 border-t border-[#d4e3e3] pt-6">
                <h3 className="mb-3 text-sm font-medium">รูปสินค้า</h3>
                <div className="flex flex-wrap items-start gap-4">
                  {form.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- พรีวิวรูปที่เลือก
                    <img src={form.imageUrl} alt="ตัวอย่างรูปสินค้า" className="h-28 w-28 rounded-lg border border-[#d4e3e3] object-cover" />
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
                    <label htmlFor="p-img" className="text-sm text-[#53696b]">หรือวางลิงก์รูป</label>
                    <input
                      id="p-img"
                      type="text"
                      placeholder="https://... หรือ /media/..."
                      className={inputCls}
                      value={form.imageUrl.startsWith("data:") ? "" : form.imageUrl}
                      onChange={(e) => set("imageUrl", e.target.value)}
                    />
                    <p className="text-sm text-[#53696b]">PNG, JPG หรือ WebP ไม่เกิน 8 MB</p>
                  </div>
                </div>
              </div>

              {/* ───── รูปเพิ่มเติม ───── */}
              <div className="mt-8 border-t border-[#d4e3e3] pt-6">
                <h3 className="mb-1 text-sm font-medium">รูปเพิ่มเติม (แสดงในหน้าต่างรายละเอียดบนเว็บ)</h3>
                <p className="mb-3 text-sm text-[#53696b]">ได้สูงสุด {MAX_GALLERY} รูป · ใช้ลูกศรเพื่อเรียงลำดับ</p>
                <ul className="flex flex-wrap gap-3">
                  {form.gallery.map((src, i) => (
                    <li key={src + i} className="w-28">
                      {/* eslint-disable-next-line @next/next/no-img-element -- พรีวิวรูป */}
                      <img src={src} alt={`รูปเพิ่มเติม ${i + 1}`} className="h-28 w-28 rounded-lg border border-[#d4e3e3] object-cover" />
                      <div className="mt-1 flex justify-between">
                        <button type="button" className="h-8 w-8 rounded text-sm hover:bg-[#eef5f5] disabled:opacity-30" aria-label="เลื่อนไปก่อนหน้า" disabled={i === 0} onClick={() => moveGallery(i, -1)}>←</button>
                        <button type="button" className="h-8 rounded px-2 text-sm text-[#b3261e] hover:bg-[#fdecea]" onClick={() => setForm((x) => ({ ...x, gallery: x.gallery.filter((_, j) => j !== i) }))}>ลบ</button>
                        <button type="button" className="h-8 w-8 rounded text-sm hover:bg-[#eef5f5] disabled:opacity-30" aria-label="เลื่อนไปถัดไป" disabled={i === form.gallery.length - 1} onClick={() => moveGallery(i, 1)}>→</button>
                      </div>
                    </li>
                  ))}
                  {form.gallery.length < MAX_GALLERY && (
                    <li>
                      <label className={`grid h-28 w-28 cursor-pointer place-items-center rounded-lg border border-dashed border-[#c4d7d7] text-center text-sm text-[#53696b] hover:bg-[#f3f9f9] ${uploading ? "pointer-events-none opacity-50" : ""}`}>
                        {uploading ? "กำลังอัปโหลด..." : "+ เพิ่มรูป"}
                        <input type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={onGallery} className="sr-only" />
                      </label>
                    </li>
                  )}
                </ul>
              </div>

              {/* ───── ข้อมูลบนหน้าเว็บ ───── */}
              <div className="mt-8 border-t border-[#d4e3e3] pt-6">
                <h3 className="mb-1 text-sm font-medium">ข้อมูลที่แสดงบนหน้าเว็บ (หน้าสินค้า)</h3>
                <p className="mb-4 text-sm text-[#53696b]">สินค้าที่ “เปิดขาย” จะแสดงบนเว็บ · รหัสสินค้า (SKU) แสดงเป็น Part No. · กลุ่มสินค้าแสดงเป็นหมวดหมู่</p>
                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="flex flex-col">
                    <label htmlFor="p-brand" className="mb-1.5 text-sm font-medium">แบรนด์</label>
                    <input id="p-brand" className={inputCls} value={form.brand} maxLength={60} placeholder="เช่น Siemens, Fanuc" onChange={(e) => set("brand", e.target.value)} />
                  </div>
                  <div className="flex flex-col">
                    <label htmlFor="p-avail" className="mb-1.5 text-sm font-medium">สถานะการจำหน่าย</label>
                    <select id="p-avail" className={inputCls} value={form.availability} onChange={(e) => set("availability", e.target.value as ProductAvailability)}>
                      {(Object.keys(AVAILABILITY_LABEL) as ProductAvailability[]).map((k) => (
                        <option key={k} value={k}>{AVAILABILITY_LABEL[k]}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col">
                    <label htmlFor="p-cond" className="mb-1.5 text-sm font-medium">สภาพสินค้า</label>
                    <select id="p-cond" className={inputCls} value={form.condition} onChange={(e) => set("condition", e.target.value as ProductCondition)}>
                      {(Object.keys(CONDITION_LABEL) as ProductCondition[]).map((k) => (
                        <option key={k} value={k}>{CONDITION_LABEL[k]}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col">
                    <label htmlFor="p-year" className="mb-1.5 text-sm font-medium">ปีผลิต (ค.ศ.)</label>
                    <input id="p-year" inputMode="numeric" className={inputCls} value={form.manufactureYear} placeholder="ไม่ระบุ" onChange={(e) => set("manufactureYear", e.target.value)} />
                  </div>
                  <div className="flex flex-col">
                    <label htmlFor="p-cd" className="mb-1.5 text-sm font-medium">รายละเอียดสภาพ (ไทย)</label>
                    <input id="p-cd" className={inputCls} value={form.conditionDetail} maxLength={120} placeholder="เช่น Refurbished ผ่านการทดสอบแล้ว" onChange={(e) => set("conditionDetail", e.target.value)} />
                  </div>
                  <div className="flex flex-col">
                    <label htmlFor="p-cd-en" className="mb-1.5 text-sm font-medium">รายละเอียดสภาพ (English)</label>
                    <input id="p-cd-en" lang="en" className={inputCls} value={form.conditionDetailEn} maxLength={120} onChange={(e) => set("conditionDetailEn", e.target.value)} />
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-3 sm:col-span-2">
                    <input type="checkbox" className="h-5 w-5 accent-[#008080]" checked={form.showPrice} onChange={(e) => set("showPrice", e.target.checked)} />
                    <span className="text-sm font-medium">แสดงราคาบนเว็บ <span className="font-normal text-[#53696b]">(ไม่เลือก = “ติดต่อสอบถามราคา”)</span></span>
                  </label>
                  <div className="flex flex-col">
                    <label htmlFor="p-pn" className="mb-1.5 text-sm font-medium">หมายเหตุราคา (ไทย)</label>
                    <input id="p-pn" className={inputCls} value={form.priceNote} maxLength={200} placeholder="เช่น ยังไม่รวม VAT และค่าจัดส่ง" onChange={(e) => set("priceNote", e.target.value)} />
                  </div>
                  <div className="flex flex-col">
                    <label htmlFor="p-pn-en" className="mb-1.5 text-sm font-medium">หมายเหตุราคา (English)</label>
                    <input id="p-pn-en" lang="en" className={inputCls} value={form.priceNoteEn} maxLength={200} onChange={(e) => set("priceNoteEn", e.target.value)} />
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-3 sm:col-span-2">
                    <input type="checkbox" className="h-5 w-5 accent-[#008080]" checked={form.showStock} onChange={(e) => set("showStock", e.target.checked)} />
                    <span className="text-sm font-medium">แสดงจำนวนในสต็อกบนเว็บ <span className="font-normal text-[#53696b]">(ไม่เลือก = “สอบถามจำนวนกับทีมงาน”)</span></span>
                  </label>

                  <div className="flex flex-col">
                    <label htmlFor="p-wm" className="mb-1.5 text-sm font-medium">ระยะประกัน (เดือน)</label>
                    <input id="p-wm" inputMode="numeric" className={inputCls} value={form.warrantyMonths} placeholder="ไม่มีประกัน" onChange={(e) => set("warrantyMonths", e.target.value)} />
                  </div>
                  <div className="flex flex-col">
                    <label htmlFor="p-wp" className="mb-1.5 text-sm font-medium">ผู้รับประกัน</label>
                    <input id="p-wp" className={inputCls} value={form.warrantyProvider} maxLength={120} placeholder="เช่น Absolute Design" onChange={(e) => set("warrantyProvider", e.target.value)} />
                  </div>
                  <div className="flex flex-col sm:col-span-2">
                    <label htmlFor="p-wt" className="mb-1.5 text-sm font-medium">เงื่อนไขการรับประกัน (ไทย)</label>
                    <textarea id="p-wt" rows={3} maxLength={2000} className={`${inputCls} h-auto py-2.5`} value={form.warrantyTerms} onChange={(e) => set("warrantyTerms", e.target.value)} />
                  </div>
                  <div className="flex flex-col sm:col-span-2">
                    <label htmlFor="p-wt-en" className="mb-1.5 text-sm font-medium">เงื่อนไขการรับประกัน (English)</label>
                    <textarea id="p-wt-en" lang="en" rows={3} maxLength={2000} className={`${inputCls} h-auto py-2.5`} value={form.warrantyTermsEn} onChange={(e) => set("warrantyTermsEn", e.target.value)} />
                  </div>
                  <div className="flex flex-col">
                    <label htmlFor="p-sort" className="mb-1.5 text-sm font-medium">ลำดับการแสดง</label>
                    <input id="p-sort" inputMode="numeric" className={inputCls} value={form.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} />
                    <span className="mt-1 text-xs text-[#53696b]">เลขน้อยแสดงก่อน (เท่ากันเรียงตามวันที่เพิ่มล่าสุด)</span>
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
