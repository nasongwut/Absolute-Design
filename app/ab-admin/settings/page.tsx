"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { IBM_Plex_Sans_Thai } from "next/font/google";

const plex = IBM_Plex_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600"],
});

type Company = {
  nameTh: string;
  nameEn: string;
  taxId: string;
  branch: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  province: string;
  postalCode: string;
  logo: string; // data URL หรือ URL ของรูป
};

const empty: Company = {
  nameTh: "",
  nameEn: "",
  taxId: "",
  branch: "สำนักงานใหญ่",
  phone: "",
  email: "",
  website: "",
  address: "",
  province: "",
  postalCode: "",
  logo: "",
};

type Errors = Partial<Record<keyof Company, string>>;

function validate(v: Company): Errors {
  const e: Errors = {};
  if (!v.nameTh.trim()) e.nameTh = "กรุณากรอกชื่อบริษัท";
  if (v.taxId && !/^\d{13}$/.test(v.taxId))
    e.taxId = "เลขประจำตัวผู้เสียภาษีต้องมี 13 หลัก";
  if (v.email && !/^\S+@\S+\.\S+$/.test(v.email))
    e.email = "รูปแบบอีเมลไม่ถูกต้อง";
  if (v.postalCode && !/^\d{5}$/.test(v.postalCode))
    e.postalCode = "รหัสไปรษณีย์ต้องมี 5 หลัก";
  return e;
}

const inputBase =
  "h-11 w-full rounded-md border bg-white px-3.5 text-[#15222c] placeholder:text-[#8a98a3] " +
  "focus-visible:border-[#1d5fbf] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/30";

function Field({
  label,
  error,
  hint,
  children,
  htmlFor,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
  htmlFor: string;
}) {
  return (
    <div className="flex flex-col">
      <label htmlFor={htmlFor} className="mb-1.5 text-sm font-medium">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="mt-1.5 text-sm text-[#b3261e]">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-sm text-[#5b6b78]">{hint}</p>
      ) : null}
    </div>
  );
}

function Section({
  title,
  desc,
  children,
}: {
  title: string;
  desc: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-6 border-t border-[#d5dce1] py-8 md:grid-cols-[1fr_2fr] md:gap-12">
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-1 max-w-[32ch] text-sm leading-relaxed text-[#5b6b78]">
          {desc}
        </p>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">{children}</div>
    </section>
  );
}

export default function CompanySettingsPage() {
  const [form, setForm] = useState<Company>(empty);
  const [saved, setSaved] = useState<Company>(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  useEffect(() => {
    fetch("/api/admin/company")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data: Company) => {
        const merged = { ...empty, ...data };
        setForm(merged);
        setSaved(merged);
      })
      .catch(() =>
        setNotice({ ok: false, text: "โหลดข้อมูลบริษัทไม่สำเร็จ" })
      )
      .finally(() => setLoading(false));
  }, []);

  const dirty = JSON.stringify(form) !== JSON.stringify(saved);

  function set<K extends keyof Company>(key: K, value: Company[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
    setNotice(null);
  }

  function onLogo(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) {
      setErrors((x) => ({ ...x, logo: "รองรับไฟล์ PNG, JPG, WebP หรือ SVG" }));
      return;
    }
    if (file.size > 1024 * 1024) {
      setErrors((x) => ({ ...x, logo: "ไฟล์ต้องไม่เกิน 1 MB" }));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => set("logo", String(reader.result));
    reader.readAsDataURL(file);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const errs = validate(form);
    setErrors(errs);
    if (Object.keys(errs).length) {
      setNotice({ ok: false, text: "กรุณาแก้ไขข้อมูลที่ไม่ถูกต้อง" });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/admin/company", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error();
      setSaved(form);
      setNotice({ ok: true, text: "บันทึกข้อมูลบริษัทแล้ว" });
    } catch {
      setNotice({ ok: false, text: "บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง" });
    } finally {
      setSaving(false);
    }
  }

  const cls = (k: keyof Company) =>
    `${inputBase} ${errors[k] ? "border-[#b3261e]" : "border-[#c9d2d9]"}`;
  const aria = (k: keyof Company) => ({
    "aria-invalid": errors[k] ? true : undefined,
    "aria-describedby": errors[k] ? `${k}-error` : undefined,
  });

  return (
    <main className={`${plex.className} min-h-dvh bg-[#f1f4f6] text-[#15222c]`}>
      <form
        onSubmit={onSubmit}
        noValidate
        className="mx-auto max-w-4xl px-5 pb-28 pt-10 md:px-8"
      >
        <header className="mb-8">
          <h1 className="text-3xl font-semibold">ตั้งค่าบริษัท</h1>
          <p className="mt-2 text-[#5b6b78]">
            ข้อมูลนี้จะแสดงบนใบเสนอราคา ใบกำกับภาษี และอีเมลที่ระบบส่งออก
          </p>
        </header>

        <fieldset disabled={loading || saving} className="min-w-0">
          <Section
            title="โลโก้"
            desc="ใช้แสดงบนเอกสารและหน้าเข้าสู่ระบบ ไฟล์ไม่เกิน 1 MB"
          >
            <div className="flex items-center gap-5 sm:col-span-2">
              <div className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-lg border border-dashed border-[#9fb0bc] bg-white">
                {form.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={form.logo}
                    alt="โลโก้บริษัท"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <span className="text-sm text-[#8a98a3]">ไม่มีโลโก้</span>
                )}
              </div>
              <div className="flex flex-col items-start gap-2">
                <div className="flex gap-2">
                  <label
                    htmlFor="logo"
                    className="inline-flex h-10 cursor-pointer items-center rounded-md border border-[#c9d2d9] bg-white px-4 text-sm font-medium hover:bg-[#f7f9fa] focus-within:ring-4 focus-within:ring-[#1d5fbf]/30"
                  >
                    เลือกรูปโลโก้
                    <input
                      id="logo"
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={onLogo}
                      className="sr-only"
                    />
                  </label>
                  {form.logo && (
                    <button
                      type="button"
                      onClick={() => set("logo", "")}
                      className="h-10 rounded-md px-3 text-sm text-[#b3261e] hover:bg-[#fdecea] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#b3261e]/25"
                    >
                      ลบรูป
                    </button>
                  )}
                </div>
                {errors.logo && (
                  <p className="text-sm text-[#b3261e]">{errors.logo}</p>
                )}
              </div>
            </div>
          </Section>

          <Section
            title="ข้อมูลทั่วไป"
            desc="ชื่อและเลขประจำตัวผู้เสียภาษีตามที่จดทะเบียน"
          >
            <div className="sm:col-span-2">
              <Field label="ชื่อบริษัท (ไทย)" htmlFor="nameTh" error={errors.nameTh}>
                <input
                  id="nameTh"
                  className={cls("nameTh")}
                  value={form.nameTh}
                  onChange={(e) => set("nameTh", e.target.value)}
                  {...aria("nameTh")}
                />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="ชื่อบริษัท (อังกฤษ)" htmlFor="nameEn">
                <input
                  id="nameEn"
                  className={cls("nameEn")}
                  value={form.nameEn}
                  onChange={(e) => set("nameEn", e.target.value)}
                />
              </Field>
            </div>
            <Field
              label="เลขประจำตัวผู้เสียภาษี"
              htmlFor="taxId"
              error={errors.taxId}
              hint="ตัวเลข 13 หลัก ไม่ต้องใส่ขีด"
            >
              <input
                id="taxId"
                inputMode="numeric"
                maxLength={13}
                className={cls("taxId")}
                value={form.taxId}
                onChange={(e) => set("taxId", e.target.value.replace(/\D/g, ""))}
                {...aria("taxId")}
              />
            </Field>
            <Field label="สาขา" htmlFor="branch">
              <input
                id="branch"
                className={cls("branch")}
                value={form.branch}
                onChange={(e) => set("branch", e.target.value)}
              />
            </Field>
          </Section>

          <Section
            title="ช่องทางติดต่อ"
            desc="ใช้เป็นข้อมูลติดต่อบนเอกสารและอีเมลถึงลูกค้า"
          >
            <Field label="โทรศัพท์" htmlFor="phone">
              <input
                id="phone"
                type="tel"
                className={cls("phone")}
                value={form.phone}
                onChange={(e) => set("phone", e.target.value)}
              />
            </Field>
            <Field label="อีเมล" htmlFor="email" error={errors.email}>
              <input
                id="email"
                type="email"
                className={cls("email")}
                value={form.email}
                onChange={(e) => set("email", e.target.value)}
                {...aria("email")}
              />
            </Field>
            <div className="sm:col-span-2">
              <Field label="เว็บไซต์" htmlFor="website">
                <input
                  id="website"
                  type="url"
                  placeholder="https://"
                  className={cls("website")}
                  value={form.website}
                  onChange={(e) => set("website", e.target.value)}
                />
              </Field>
            </div>
          </Section>

          <Section title="ที่อยู่" desc="ที่อยู่ตามหนังสือรับรองบริษัท">
            <div className="sm:col-span-2">
              <Field label="ที่อยู่" htmlFor="address">
                <textarea
                  id="address"
                  rows={3}
                  className={`${cls("address")} h-auto resize-y py-2.5`}
                  value={form.address}
                  onChange={(e) => set("address", e.target.value)}
                />
              </Field>
            </div>
            <Field label="จังหวัด" htmlFor="province">
              <input
                id="province"
                className={cls("province")}
                value={form.province}
                onChange={(e) => set("province", e.target.value)}
              />
            </Field>
            <Field label="รหัสไปรษณีย์" htmlFor="postalCode" error={errors.postalCode}>
              <input
                id="postalCode"
                inputMode="numeric"
                maxLength={5}
                className={cls("postalCode")}
                value={form.postalCode}
                onChange={(e) =>
                  set("postalCode", e.target.value.replace(/\D/g, ""))
                }
                {...aria("postalCode")}
              />
            </Field>
          </Section>
        </fieldset>

        <div className="fixed inset-x-0 bottom-0 md:left-64 border-t border-[#d5dce1] bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-5 py-3 md:px-8">
            <p
              role="status"
              className={`text-sm ${
                notice
                  ? notice.ok
                    ? "text-[#1b6e3c]"
                    : "text-[#b3261e]"
                  : "text-[#5b6b78]"
              }`}
            >
              {notice?.text ?? (dirty ? "มีการแก้ไขที่ยังไม่ได้บันทึก" : "")}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!dirty || saving}
                onClick={() => {
                  setForm(saved);
                  setErrors({});
                  setNotice(null);
                }}
                className="h-11 rounded-md border border-[#c9d2d9] px-5 font-medium hover:bg-[#f7f9fa] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/30 disabled:cursor-not-allowed disabled:opacity-50"
              >
                ยกเลิกการแก้ไข
              </button>
              <button
                type="submit"
                disabled={!dirty || saving || loading}
                className="h-11 rounded-md bg-[#1d5fbf] px-6 font-semibold text-white hover:bg-[#174d9c] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1d5fbf]/40 disabled:cursor-not-allowed disabled:bg-[#9fb4d3]"
              >
                {saving ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
              </button>
            </div>
          </div>
        </div>
      </form>
    </main>
  );
}
