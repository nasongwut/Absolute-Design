"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { adminFont as plex } from "@/components/admin/font";
import MicrosoftSettings from "@/components/admin/MicrosoftSettings";
import {
  DAYS,
  defaultHours,
  summarizeHours,
  validateHours,
  type DayHours,
} from "@/lib/business-hours";


type Company = {
  nameTh: string;
  nameEn: string;
  taxId: string;
  branch: string;
  phone: string;
  email: string;
  website: string;
  lineId: string;
  whatsapp: string;
  wechat: string;
  address: string;
  addressEn: string;
  province: string;
  postalCode: string;
  latitude: string; // พิกัดหมุดบน Google Maps
  longitude: string;
  hours: DayHours[]; // เวลาทำการ จันทร์ → อาทิตย์
  hoursNote: string;
  hoursNoteEn: string;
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
  lineId: "",
  whatsapp: "",
  wechat: "",
  address: "",
  addressEn: "",
  province: "",
  postalCode: "",
  latitude: "",
  longitude: "",
  hours: defaultHours(),
  hoursNote: "",
  hoursNoteEn: "",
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
  const hoursError = validateHours(v.hours);
  if (hoursError) e.hours = hoursError;
  if (v.hoursNote.length > 200) e.hoursNote = "หมายเหตุยาวเกิน 200 ตัวอักษร";
  if (v.hoursNoteEn.length > 200) e.hoursNoteEn = "หมายเหตุยาวเกิน 200 ตัวอักษร";
  const compact = (x: string) => x.replace(/[\s-]/g, "");
  if (v.whatsapp && !/^\+?\d{8,15}$/.test(compact(v.whatsapp)))
    e.whatsapp = "เบอร์ WhatsApp ต้องเป็นตัวเลข 8–15 หลัก ใส่รหัสประเทศ เช่น +66812345678";
  if (v.wechat && !/^[A-Za-z][\w-]{5,19}$/.test(v.wechat))
    e.wechat = "WeChat ID ต้องมี 6–20 ตัว ขึ้นต้นด้วยตัวอักษรภาษาอังกฤษ";
  const hasLat = v.latitude !== "";
  const hasLng = v.longitude !== "";
  if (hasLat !== hasLng) {
    const msg = "กรุณากรอกละติจูดและลองจิจูดให้ครบทั้งสองช่อง";
    e.latitude = msg;
    e.longitude = msg;
  } else if (hasLat) {
    const lat = Number(v.latitude);
    const lng = Number(v.longitude);
    if (!Number.isFinite(lat) || Math.abs(lat) > 90)
      e.latitude = "ละติจูดต้องอยู่ระหว่าง -90 ถึง 90";
    if (!Number.isFinite(lng) || Math.abs(lng) > 180)
      e.longitude = "ลองจิจูดต้องอยู่ระหว่าง -180 ถึง 180";
  }
  return e;
}

// อ่านพิกัดจากลิงก์ Google Maps (ลิงก์เต็ม) หรือข้อความพิกัด เช่น "13.7563, 100.5018"
function parseMapLink(input: string): { lat: string; lng: string } | null {
  let t = input.trim();
  try {
    t = decodeURIComponent(t);
  } catch {}
  const n = "(-?\\d{1,3}(?:\\.\\d+)?)";
  const patterns = [
    new RegExp(`!3d${n}!4d${n}`), // พิกัดของหมุดสถานที่
    new RegExp(`@${n},${n}`), // ตำแหน่งกลางแผนที่
    new RegExp(`[?&](?:q|ll|query|destination)=${n},\\s*${n}`),
    new RegExp(`^${n}\\s*,\\s*${n}$`), // พิมพ์พิกัดตรง ๆ
  ];
  for (const re of patterns) {
    const m = t.match(re);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat: m[1], lng: m[2] };
    }
  }
  return null;
}

const inputBase =
  "h-11 w-full rounded-lg border bg-white px-3.5 text-[#10292b] placeholder:text-[#8aa0a2] " +
  "focus-visible:border-[#008080] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/30";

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
        <p className="mt-1.5 text-sm text-[#53696b]">{hint}</p>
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
    <section className="grid gap-6 border-t border-[#d4e3e3] py-8 md:grid-cols-[1fr_2fr] md:gap-12">
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-1 max-w-[32ch] text-sm leading-relaxed text-[#53696b]">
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

  function setDay(i: number, patch: Partial<DayHours>) {
    set(
      "hours",
      form.hours.map((d, idx) => (idx === i ? { ...d, ...patch } : d))
    );
  }

  // คัดลอกเวลาของวันจันทร์ไปยังทุกวันที่เปิดทำการ
  function copyMonday() {
    const mon = form.hours[0];
    set(
      "hours",
      form.hours.map((d) => (d.open ? { ...d, from: mon.from, to: mon.to } : d))
    );
  }

  const [mapLink, setMapLink] = useState("");
  const [mapNote, setMapNote] = useState("");

  const pinned =
    form.latitude !== "" &&
    form.longitude !== "" &&
    Number.isFinite(Number(form.latitude)) &&
    Number.isFinite(Number(form.longitude)) &&
    Math.abs(Number(form.latitude)) <= 90 &&
    Math.abs(Number(form.longitude)) <= 180;

  function onMapLink(value: string) {
    setMapLink(value);
    const hit = parseMapLink(value);
    if (hit) {
      set("latitude", hit.lat);
      set("longitude", hit.lng);
      setMapNote("");
    } else if (value.trim()) {
      setMapNote(
        /goo\.gl|maps\.app/.test(value)
          ? "อ่านพิกัดจากลิงก์แบบย่อไม่ได้ กรุณาเปิดลิงก์ในเบราว์เซอร์แล้วคัดลอกลิงก์เต็มจากแถบที่อยู่ หรือกรอกพิกัดเอง"
          : "ไม่พบพิกัดในลิงก์นี้ ลองคัดลอกลิงก์เต็มจาก Google Maps หรือกรอกพิกัดเอง"
      );
    } else {
      setMapNote("");
    }
  }

  function locateMe() {
    if (!navigator.geolocation) {
      setMapNote("เบราว์เซอร์นี้ไม่รองรับการระบุตำแหน่ง");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        set("latitude", pos.coords.latitude.toFixed(6));
        set("longitude", pos.coords.longitude.toFixed(6));
        setMapNote("");
      },
      () => setMapNote("ขอตำแหน่งไม่สำเร็จ ตรวจสอบว่าอนุญาตให้เว็บไซต์ใช้ตำแหน่งแล้ว"),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function clearPin() {
    set("latitude", "");
    set("longitude", "");
    setMapLink("");
    setMapNote("");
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
    `${inputBase} ${errors[k] ? "border-[#b3261e]" : "border-[#c4d7d7]"}`;
  const aria = (k: keyof Company) => ({
    "aria-invalid": errors[k] ? true : undefined,
    "aria-describedby": errors[k] ? `${k}-error` : undefined,
  });

  return (
    <main className={`${plex.className} min-h-dvh bg-[#eef5f5] text-[#10292b]`}>
      <form
        onSubmit={onSubmit}
        noValidate
        className="mx-auto max-w-4xl px-5 pt-10 md:px-8"
      >
        <header className="mb-8">
          <h1 className="text-3xl font-semibold">ตั้งค่าบริษัท</h1>
          <p className="mt-2 text-[#53696b]">
            ข้อมูลนี้จะแสดงบนใบเสนอราคา ใบกำกับภาษี และอีเมลที่ระบบส่งออก
          </p>
        </header>

        <fieldset disabled={loading || saving} className="min-w-0">
          <Section
            title="โลโก้"
            desc="ใช้แสดงบนเอกสารและหน้าเข้าสู่ระบบ ไฟล์ไม่เกิน 1 MB"
          >
            <div className="flex items-center gap-5 sm:col-span-2">
              <div className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-lg border border-dashed border-[#9cbfbf] bg-white">
                {form.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={form.logo}
                    alt="โลโก้บริษัท"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <span className="text-sm text-[#8aa0a2]">ไม่มีโลโก้</span>
                )}
              </div>
              <div className="flex flex-col items-start gap-2">
                <div className="flex gap-2">
                  <label
                    htmlFor="logo"
                    className="inline-flex h-10 cursor-pointer items-center rounded-lg border border-[#c4d7d7] bg-white px-4 text-sm font-medium hover:bg-[#f3f9f9] focus-within:ring-4 focus-within:ring-[#008080]/30"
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
                      className="h-10 rounded-lg px-3 text-sm text-[#b3261e] hover:bg-[#fdecea] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#b3261e]/25"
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

          <Section
            title="ช่องทางแชท"
            desc="ให้ลูกค้าทักหาได้สะดวก ใช้แสดงบนเอกสารและหน้าเว็บไซต์"
          >
            <Field label="LINE" htmlFor="lineId" hint="LINE ID เช่น @mycompany">
              <input
                id="lineId"
                className={cls("lineId")}
                value={form.lineId}
                onChange={(e) => set("lineId", e.target.value.trim())}
              />
            </Field>
            <Field
              label="WhatsApp"
              htmlFor="whatsapp"
              error={errors.whatsapp}
              hint="ใส่รหัสประเทศ เช่น +66812345678"
            >
              <input
                id="whatsapp"
                type="tel"
                className={cls("whatsapp")}
                value={form.whatsapp}
                onChange={(e) => set("whatsapp", e.target.value)}
                {...aria("whatsapp")}
              />
            </Field>
            <Field label="WeChat ID" htmlFor="wechat" error={errors.wechat}>
              <input
                id="wechat"
                className={cls("wechat")}
                value={form.wechat}
                onChange={(e) => set("wechat", e.target.value.trim())}
                {...aria("wechat")}
              />
            </Field>
          </Section>

          <Section title="ที่อยู่" desc="ที่อยู่ตามหนังสือรับรองบริษัท">
            <div className="sm:col-span-2">
              <Field label="ที่อยู่ (ไทย)" htmlFor="address">
                <textarea
                  id="address"
                  rows={3}
                  className={`${cls("address")} h-auto resize-y py-2.5`}
                  value={form.address}
                  onChange={(e) => set("address", e.target.value)}
                />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="ที่อยู่ (อังกฤษ)" htmlFor="addressEn" hint="แสดงบนเว็บไซต์ภาษาอังกฤษ ถ้าเว้นว่างจะแสดงที่อยู่ภาษาไทย">
                <textarea
                  id="addressEn"
                  lang="en"
                  rows={3}
                  className={`${cls("addressEn")} h-auto resize-y py-2.5`}
                  value={form.addressEn}
                  onChange={(e) => set("addressEn", e.target.value)}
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

          <Section
            title="ที่ตั้งบนแผนที่"
            desc="ปักหมุดตำแหน่งบริษัทบน Google Maps ให้ลูกค้าค้นหาและนำทางมาได้"
          >
            <div className="sm:col-span-2">
              <Field
                label="วางลิงก์จาก Google Maps"
                htmlFor="mapLink"
                error={mapNote || undefined}
                hint="เปิด Google Maps เลือกสถานที่ กดแชร์ แล้วคัดลอกลิงก์มาวาง ระบบจะอ่านพิกัดให้อัตโนมัติ"
              >
                <input
                  id="mapLink"
                  className={`${inputBase} ${mapNote ? "border-[#b3261e]" : "border-[#c4d7d7]"}`}
                  placeholder="https://www.google.com/maps/..."
                  value={mapLink}
                  onChange={(e) => onMapLink(e.target.value)}
                  aria-invalid={mapNote ? true : undefined}
                  aria-describedby={mapNote ? "mapLink-error" : undefined}
                />
              </Field>
            </div>
            <Field label="ละติจูด" htmlFor="latitude" error={errors.latitude} hint="เช่น 13.756331">
              <input
                id="latitude"
                inputMode="decimal"
                className={cls("latitude")}
                value={form.latitude}
                onChange={(e) => set("latitude", e.target.value.replace(/[^\d.-]/g, ""))}
                {...aria("latitude")}
              />
            </Field>
            <Field label="ลองจิจูด" htmlFor="longitude" error={errors.longitude} hint="เช่น 100.501765">
              <input
                id="longitude"
                inputMode="decimal"
                className={cls("longitude")}
                value={form.longitude}
                onChange={(e) => set("longitude", e.target.value.replace(/[^\d.-]/g, ""))}
                {...aria("longitude")}
              />
            </Field>

            <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
              <button
                type="button"
                onClick={locateMe}
                className="h-10 rounded-lg border border-[#c4d7d7] bg-white px-4 text-sm font-medium hover:bg-[#f3f9f9] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/30"
              >
                ใช้ตำแหน่งปัจจุบันของฉัน
              </button>
              {pinned && (
                <>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${form.latitude},${form.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 items-center rounded-lg px-3 text-sm font-medium text-[#008080] hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/30"
                  >
                    เปิดใน Google Maps
                  </a>
                  <button
                    type="button"
                    onClick={clearPin}
                    className="h-10 rounded-lg px-3 text-sm text-[#b3261e] hover:bg-[#fdecea] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#b3261e]/25"
                  >
                    ลบหมุด
                  </button>
                </>
              )}
            </div>

            <div className="overflow-hidden rounded-2xl border border-[#d4e3e3] bg-white shadow-[0_1px_3px_rgba(16,41,43,0.06)] sm:col-span-2">
              {pinned ? (
                <iframe
                  title="ตำแหน่งบริษัทบนแผนที่"
                  src={`https://www.google.com/maps?q=${form.latitude},${form.longitude}&z=16&output=embed`}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  className="block h-72 w-full border-0"
                />
              ) : (
                <div className="grid h-40 place-items-center px-4 text-center text-sm text-[#53696b]">
                  ยังไม่ได้ปักหมุด วางลิงก์ Google Maps หรือกรอกพิกัดเพื่อดูตัวอย่างแผนที่
                </div>
              )}
            </div>
          </Section>

          <Section
            title="เวลาทำการ"
            desc="วันและเวลาที่ลูกค้าติดต่อหรือมารับบริการได้ ใช้แสดงบนเอกสารและหน้าเว็บไซต์"
          >
            <div className="sm:col-span-2">
              <ul className="divide-y divide-[#e3eded] rounded-2xl border border-[#d4e3e3] bg-white shadow-[0_1px_3px_rgba(16,41,43,0.06)]">
                {DAYS.map((day, i) => {
                  const h = form.hours[i];
                  return (
                    <li key={day} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                      <span className="w-24 shrink-0 font-medium">{day}</span>
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={h.open}
                          onChange={(e) => setDay(i, { open: e.target.checked })}
                          className="h-5 w-5 accent-[#008080]"
                        />
                        เปิดทำการ
                      </label>
                      {h.open ? (
                        <div className="ml-auto flex items-center gap-2">
                          <input
                            type="time"
                            aria-label={`${day} เวลาเปิด`}
                            value={h.from}
                            onChange={(e) => setDay(i, { from: e.target.value })}
                            className="h-10 w-[7.5rem] rounded-lg border border-[#c4d7d7] bg-white px-2.5 text-[#10292b] focus-visible:border-[#008080] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/30"
                          />
                          <span aria-hidden="true" className="text-sm text-[#53696b]">ถึง</span>
                          <input
                            type="time"
                            aria-label={`${day} เวลาปิด`}
                            value={h.to}
                            onChange={(e) => setDay(i, { to: e.target.value })}
                            className="h-10 w-[7.5rem] rounded-lg border border-[#c4d7d7] bg-white px-2.5 text-[#10292b] focus-visible:border-[#008080] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/30"
                          />
                        </div>
                      ) : (
                        <span className="ml-auto text-sm text-[#53696b]">ปิดทำการ</span>
                      )}
                    </li>
                  );
                })}
              </ul>
              {errors.hours && (
                <p id="hours-error" role="alert" className="mt-1.5 text-sm text-[#b3261e]">
                  {errors.hours}
                </p>
              )}
            </div>

            <div className="sm:col-span-2">
              <button
                type="button"
                onClick={copyMonday}
                disabled={!form.hours[0].open}
                className="h-10 rounded-lg border border-[#c4d7d7] bg-white px-4 text-sm font-medium hover:bg-[#f3f9f9] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/30 disabled:cursor-not-allowed disabled:opacity-50"
              >
                ใช้เวลาของวันจันทร์กับทุกวันที่เปิดทำการ
              </button>
            </div>

            <div className="sm:col-span-2">
              <Field
                label="หมายเหตุ (ไทย)"
                htmlFor="hoursNote"
                error={errors.hoursNote}
                hint="เช่น หยุดวันนักขัตฤกษ์ หรือพักเที่ยง 12:00–13:00"
              >
                <input
                  id="hoursNote"
                  maxLength={200}
                  className={cls("hoursNote")}
                  value={form.hoursNote}
                  onChange={(e) => set("hoursNote", e.target.value)}
                  {...aria("hoursNote")}
                />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field
                label="หมายเหตุ (อังกฤษ)"
                htmlFor="hoursNoteEn"
                error={errors.hoursNoteEn}
                hint="เช่น Closed on public holidays"
              >
                <input
                  id="hoursNoteEn"
                  lang="en"
                  maxLength={200}
                  className={cls("hoursNoteEn")}
                  value={form.hoursNoteEn}
                  onChange={(e) => set("hoursNoteEn", e.target.value)}
                  {...aria("hoursNoteEn")}
                />
              </Field>
            </div>

            {!validateHours(form.hours) && (
              <div className="rounded-lg bg-[#e5efef] px-4 py-3 text-sm sm:col-span-2">
                <p className="mb-1 font-medium">ข้อความที่จะแสดง</p>
                {summarizeHours(form.hours).map((line) => (
                  <p key={line} className="text-[#3d5456]">{line}</p>
                ))}
                {form.hoursNote && <p className="mt-1 text-[#3d5456]">{form.hoursNote}</p>}
              </div>
            )}
          </Section>
        </fieldset>

        <div className="fixed inset-x-0 bottom-0 md:left-64 border-t border-[#d4e3e3] bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-5 py-3 md:px-8">
            <p
              role="status"
              className={`text-sm ${
                notice
                  ? notice.ok
                    ? "text-[#1b6e3c]"
                    : "text-[#b3261e]"
                  : "text-[#53696b]"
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
                className="h-11 rounded-lg border border-[#c4d7d7] px-5 font-medium hover:bg-[#f3f9f9] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/30 disabled:cursor-not-allowed disabled:opacity-50"
              >
                ยกเลิกการแก้ไข
              </button>
              <button
                type="submit"
                disabled={!dirty || saving || loading}
                className="h-11 rounded-lg bg-[#008080] px-6 font-semibold text-white hover:bg-[#006666] shadow-[0_6px_16px_-8px_rgba(0,128,128,0.7)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/40 disabled:cursor-not-allowed disabled:bg-[#8fc7c7]"
              >
                {saving ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* แยกจากฟอร์มข้อมูลบริษัท: มีปุ่มบันทึกและทดสอบของตัวเอง */}
      <div className="mx-auto max-w-4xl px-5 pb-28 md:px-8">
        <Section
          title="เชื่อมต่อ Microsoft SharePoint"
          desc="ให้ระบบเข้าถึงคลังเอกสารบน SharePoint ของบริษัทผ่าน Microsoft Graph ค่าทั้งหมดเก็บในฐานข้อมูล (client secret เข้ารหัส) ไม่ต้องแก้ไฟล์ .env"
        >
          <MicrosoftSettings />
        </Section>
      </div>
    </main>
  );
}