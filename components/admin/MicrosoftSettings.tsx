"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

// ฟอร์มเชื่อมต่อ Microsoft SharePoint (หน้า /ab-admin/settings/microsoft)
// ค่าทั้งหมดเก็บในฐานข้อมูล (ไม่ใช้ .env) · client secret ส่งไปเซิร์ฟเวอร์ได้อย่างเดียว ไม่เคยส่งกลับมา

type Saved = {
  enabled: boolean;
  tenantId: string;
  clientId: string;
  secret: "none" | "ok" | "unreadable";
  secretHint: string;
  secretExpiresAt: string;
  storage: "sharepoint" | "onedrive";
  oneDriveUser: string;
  siteUrl: string;
  siteName: string;
  driveId: string;
  driveName: string;
  folderPath: string;
  lastTestAt: string;
  lastTestOk: boolean | null;
  lastTestMessage: string;
  updatedBy: string;
  updatedAt: string;
};

type Form = {
  enabled: boolean;
  tenantId: string;
  clientId: string;
  clientSecret: string;
  clearSecret: boolean;
  secretExpiresAt: string;
  storage: "sharepoint" | "onedrive";
  oneDriveUser: string;
  siteUrl: string;
  driveId: string;
  folderPath: string;
};

type Drive = { id: string; name: string; webUrl: string };
type TestResult = { ok: boolean; message?: string; site?: { name: string; webUrl: string }; drives?: Drive[]; folderUrl?: string };

const toForm = (s: Saved): Form => ({
  enabled: s.enabled,
  tenantId: s.tenantId,
  clientId: s.clientId,
  clientSecret: "",
  clearSecret: false,
  secretExpiresAt: s.secretExpiresAt,
  storage: s.storage,
  oneDriveUser: s.oneDriveUser,
  siteUrl: s.siteUrl,
  driveId: s.driveId,
  folderPath: s.folderPath,
});

const inputBase =
  "h-11 w-full rounded-lg border border-[#c4d7d7] bg-white px-3.5 text-[#10292b] placeholder:text-[#8aa0a2] " +
  "focus-visible:border-[#008080] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/30 " +
  "disabled:bg-[#f3f7f7] disabled:text-[#53696b]";
const btnGhost =
  "h-10 rounded-lg border border-[#c4d7d7] bg-white px-4 text-sm font-medium hover:bg-[#f3f9f9] " +
  "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/30 disabled:cursor-not-allowed disabled:opacity-50";

function Field({ label, hint, htmlFor, children }: { label: string; hint?: React.ReactNode; htmlFor: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col">
      <label htmlFor={htmlFor} className="mb-1.5 text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-sm text-[#53696b]">{hint}</p>}
    </div>
  );
}

function daysUntil(date: string) {
  if (!date) return null;
  return Math.ceil((Date.parse(`${date}T00:00:00Z`) - Date.now()) / 86_400_000);
}

const fmt = (iso: string) =>
  iso ? new Date(iso).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" }) : "";

export default function MicrosoftSettings() {
  const [saved, setSaved] = useState<Saved | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [replaceSecret, setReplaceSecret] = useState(false);
  const [drives, setDrives] = useState<Drive[]>([]);
  const [test, setTest] = useState<TestResult | null>(null);
  const [busy, setBusy] = useState<"" | "test" | "save">("");
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    fetch("/api/admin/microsoft")
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.message || "โหลดการตั้งค่า Microsoft ไม่สำเร็จ");
        return data as Saved;
      })
      .then((s) => {
        setSaved(s);
        setForm(toForm(s));
        if (s.driveId) setDrives([{ id: s.driveId, name: s.driveName || "คลังเอกสารที่เลือกไว้", webUrl: "" }]);
      })
      .catch((e: Error) => setLoadError(e.message));
  }, []);

  if (loadError)
    return (
      <p className="rounded-lg bg-[#fdecea] px-4 py-3 text-sm text-[#b3261e] sm:col-span-2" role="alert">
        {loadError}
      </p>
    );
  if (!form || !saved) return <p className="text-sm text-[#53696b] sm:col-span-2">กำลังโหลด...</p>;

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm((f) => (f ? { ...f, [k]: v } : f));
    setNotice(null);
  };
  const dirty = JSON.stringify(form) !== JSON.stringify(toForm(saved));
  const showSecretInput = saved.secret !== "ok" || replaceSecret || form.clearSecret;
  const expiryDays = daysUntil(form.secretExpiresAt);

  async function runTest() {
    if (!form) return;
    setBusy("test");
    setNotice(null);
    setTest(null);
    try {
      const res = await fetch("/api/admin/microsoft/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      // 401/403 จาก adminApi ส่งมาแค่ { message } → ถือว่าไม่สำเร็จ
      const data: TestResult = { ok: false, ...(await res.json().catch(() => ({ message: "ทดสอบไม่สำเร็จ" }))) };
      setTest(data);
      if (data.ok && data.drives) {
        setDrives(data.drives);
        // เลือกคลังเอกสารให้อัตโนมัติถ้ามีคลังเดียว หรือคลังเดิมไม่อยู่ในไซต์นี้แล้ว
        if (!data.drives.some((d) => d.id === form.driveId))
          set("driveId", data.drives.length === 1 ? data.drives[0].id : "");
      }
    } catch {
      setTest({ ok: false, message: "ติดต่อเซิร์ฟเวอร์ไม่ได้" });
    } finally {
      setBusy("");
    }
  }

  async function save() {
    if (!form) return;
    setBusy("save");
    setNotice(null);
    try {
      const res = await fetch("/api/admin/microsoft", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ ok: false, text: data.message || "บันทึกไม่สำเร็จ" });
        return;
      }
      setSaved(data as Saved);
      setForm(toForm(data as Saved));
      setReplaceSecret(false);
      setNotice({ ok: true, text: (data as Saved).enabled ? `บันทึกแล้ว — เชื่อมต่อ ${(data as Saved).storage === "onedrive" ? "OneDrive" : "SharePoint"} สำเร็จ` : "บันทึกแล้ว (ยังไม่เปิดใช้งาน)" });
    } catch {
      setNotice({ ok: false, text: "ติดต่อเซิร์ฟเวอร์ไม่ได้" });
    } finally {
      setBusy("");
    }
  }

  const status = !saved.enabled
    ? { text: "ยังไม่เปิดใช้งาน", cls: "bg-[#e5efef] text-[#3d5456]" }
    : saved.lastTestOk === false
      ? { text: "เชื่อมต่อมีปัญหา", cls: "bg-[#fdecea] text-[#b3261e]" }
      : { text: "เชื่อมต่อแล้ว", cls: "bg-[#e3f4e8] text-[#1b6e3c]" };

  return (
    <fieldset disabled={busy !== ""} className="contents">
      {/* สถานะ */}
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <span className={`rounded-full px-3 py-1 text-sm font-medium ${status.cls}`}>{status.text}</span>
        {saved.enabled && saved.siteName && (
          <span className="text-sm text-[#3d5456]">
            {saved.siteName}
            {saved.driveName && ` › ${saved.driveName}`}
            {saved.folderPath && ` › ${saved.folderPath}`}
          </span>
        )}
        {saved.lastTestAt && (
          <span className="w-full text-xs text-[#53696b]">
            ตรวจล่าสุด {fmt(saved.lastTestAt)}
            {saved.lastTestOk === false && saved.lastTestMessage && ` — ${saved.lastTestMessage}`}
            {saved.updatedBy && ` · แก้ไขโดย ${saved.updatedBy}`}
          </span>
        )}
      </div>

      <label className="flex items-center gap-3 sm:col-span-2">
        <input
          type="checkbox"
          checked={form.enabled}
          onChange={(e) => set("enabled", e.target.checked)}
          className="h-5 w-5 accent-[#008080]"
        />
        <span className="font-medium">เปิดใช้งานการเชื่อมต่อ SharePoint</span>
      </label>

      <Field label="Directory (tenant) ID" htmlFor="ms-tenant" hint="Microsoft Entra ID › Overview หรือโดเมน เช่น contoso.onmicrosoft.com">
        <input
          id="ms-tenant"
          className={inputBase}
          value={form.tenantId}
          onChange={(e) => set("tenantId", e.target.value)}
          placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
          autoComplete="off"
          spellCheck={false}
        />
      </Field>
      <Field label="Application (client) ID" htmlFor="ms-client" hint="App registrations › แอปที่สร้าง › Overview">
        <input
          id="ms-client"
          className={inputBase}
          value={form.clientId}
          onChange={(e) => set("clientId", e.target.value)}
          placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
          autoComplete="off"
          spellCheck={false}
        />
      </Field>

      <div className="sm:col-span-2">
        {showSecretInput ? (
          <Field
            label="Client secret (Value)"
            htmlFor="ms-secret"
            hint={
              saved.secret === "unreadable"
                ? "อ่าน secret เดิมไม่ได้แล้ว (SECRET_BOX_KEY หรือรหัสผ่านฐานข้อมูลถูกเปลี่ยน) กรุณากรอกใหม่"
                : "Certificates & secrets › Client secrets › ค่าในช่อง Value (คัดลอกได้ครั้งเดียวตอนสร้าง) · เก็บแบบเข้ารหัส"
            }
          >
            <div className="flex gap-2">
              <input
                id="ms-secret"
                type="password"
                className={inputBase}
                value={form.clientSecret}
                onChange={(e) => {
                  set("clientSecret", e.target.value);
                  if (e.target.value) set("clearSecret", false);
                }}
                placeholder={saved.secret === "ok" ? "กรอก secret ใหม่" : ""}
                autoComplete="new-password"
                spellCheck={false}
              />
              {saved.secret === "ok" && (
                <button
                  type="button"
                  className={btnGhost}
                  onClick={() => {
                    setReplaceSecret(false);
                    setForm((f) => (f ? { ...f, clientSecret: "", clearSecret: false } : f));
                  }}
                >
                  ยกเลิก
                </button>
              )}
            </div>
          </Field>
        ) : (
          <div>
            <p className="mb-1.5 text-sm font-medium">Client secret</p>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg border border-[#c4d7d7] bg-[#f3f7f7] px-3.5 py-2.5 text-sm text-[#3d5456]">
                บันทึกไว้แล้ว (ลงท้าย ••••{saved.secretHint})
              </span>
              <button type="button" className={btnGhost} onClick={() => setReplaceSecret(true)}>
                เปลี่ยน secret
              </button>
              <button
                type="button"
                className="h-10 rounded-lg px-3 text-sm text-[#b3261e] hover:bg-[#fdecea] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#b3261e]/25"
                onClick={() => setForm((f) => (f ? { ...f, clientSecret: "", clearSecret: true, enabled: false } : f))}
              >
                ลบ secret
              </button>
            </div>
          </div>
        )}
        {form.clearSecret && <p className="mt-1.5 text-sm text-[#b3261e]">จะลบ secret และปิดการเชื่อมต่อเมื่อกดบันทึก</p>}
      </div>

      <Field
        label="วันหมดอายุของ secret (ไม่บังคับ)"
        htmlFor="ms-expiry"
        hint={
          expiryDays === null ? (
            "ใส่ไว้เพื่อให้ระบบเตือนก่อนหมดอายุ (Microsoft กำหนดสูงสุด 24 เดือน)"
          ) : expiryDays < 0 ? (
            <span className="text-[#b3261e]">หมดอายุแล้ว — สร้าง secret ใหม่แล้วกรอกด้านบน</span>
          ) : expiryDays <= 30 ? (
            <span className="text-[#9a5b00]">จะหมดอายุในอีก {expiryDays} วัน</span>
          ) : (
            `เหลืออีก ${expiryDays} วัน`
          )
        }
      >
        <input
          id="ms-expiry"
          type="date"
          className={inputBase}
          value={form.secretExpiresAt}
          onChange={(e) => set("secretExpiresAt", e.target.value)}
        />
      </Field>
      <div className="hidden sm:block" />

      <fieldset className="sm:col-span-2">
        <legend className="mb-1.5 text-sm font-medium">เก็บไฟล์ที่</legend>
        <div className="flex flex-wrap gap-2">
          {([
            ["sharepoint", "SharePoint + Sites.Selected (แนะนำ)"],
            ["onedrive", "OneDrive (บัญชีองค์กร · ไม่แนะนำ)"],
          ] as const).map(([v, label]) => (
            <label
              key={v}
              className={`flex h-10 cursor-pointer items-center gap-2 rounded-lg border px-3.5 text-sm ${form.storage === v ? "border-[#008080] bg-[#e6f4f4] font-medium" : "border-[#c4d7d7] bg-white"}`}
            >
              <input
                type="radio"
                name="ms-storage"
                value={v}
                checked={form.storage === v}
                onChange={() => {
                  set("storage", v);
                  set("driveId", "");
                  setDrives([]);
                  setTest(null);
                }}
                className="accent-[#008080]"
              />
              {label}
            </label>
          ))}
        </div>
        {form.storage === "onedrive" ? (
          <p role="alert" className="mt-2 rounded-lg border border-[#f0c9c4] bg-[#fdf3f2] px-3 py-2 text-xs leading-relaxed text-[#8c1d18]">
            <b>คำเตือน:</b> โหมด OneDrive ต้องให้แอปมีสิทธิ์ <b>Files.ReadWrite.All แบบ Application</b> ซึ่งอ่าน/เขียน OneDrive ของ
            <b>ทุกคนในองค์กร</b>ได้ ถ้า Client secret รั่วจะกระทบไฟล์ทั้งบริษัท · แนะนำใช้ SharePoint + Sites.Selected แทน · ถ้าจำเป็นต้องใช้
            OneDrive ให้ใช้บัญชีบริการแยก (เช่น files@บริษัท) ที่ไม่มีไฟล์อื่น ห้ามใช้บัญชีของผู้บริหารหรือพนักงาน · การเปลี่ยนที่เก็บไฟล์ถูกบันทึกใน log
          </p>
        ) : (
          <p className="mt-2 text-xs text-[#53696b]">
            แนะนำ: ให้แอปมีสิทธิ์ <b>Sites.Selected</b> เท่านั้น แล้วอนุญาตเฉพาะไซต์ที่ใช้เก็บไฟล์ (ดูคู่มือ) — ไม่ต้องใช้ Sites.ReadWrite.All
          </p>
        )}
      </fieldset>

      {form.storage === "onedrive" ? (
      <div className="sm:col-span-2">
        <Field
          label="อีเมลเจ้าของ OneDrive"
          htmlFor="ms-onedrive"
          hint="ใช้บัญชีบริการแยกเท่านั้น (เช่น files@บริษัท) ไม่ใช่บัญชีของบุคคล · แอปต้องมีสิทธิ์ Files.ReadWrite.All แบบ Application (สิทธิ์ทั้งองค์กร) · ใช้กับ OneDrive ส่วนตัว (@outlook.com) ไม่ได้"
        >
          <input
            id="ms-onedrive"
            type="email"
            className={inputBase}
            value={form.oneDriveUser}
            onChange={(e) => {
              set("oneDriveUser", e.target.value);
              set("driveId", "");
              setDrives([]);
              setTest(null);
            }}
            placeholder="files@contoso.com"
            autoComplete="off"
            spellCheck={false}
          />
        </Field>
      </div>
      ) : (
      <div className="sm:col-span-2">
        <Field label="URL ของไซต์ SharePoint" htmlFor="ms-site" hint="เปิดไซต์ใน SharePoint แล้วคัดลอก URL จากแถบที่อยู่ (ส่วนท้าย เช่น /Shared Documents ตัดให้เอง)">
          <input
            id="ms-site"
            type="url"
            className={inputBase}
            value={form.siteUrl}
            onChange={(e) => {
              set("siteUrl", e.target.value);
              set("driveId", "");
              setDrives([]);
              setTest(null);
            }}
            placeholder="https://contoso.sharepoint.com/sites/Website"
            autoComplete="off"
            spellCheck={false}
          />
        </Field>
      </div>
      )}

      {form.storage === "sharepoint" && (
      <Field
        label="คลังเอกสาร (Document library)"
        htmlFor="ms-drive"
        hint={drives.length ? undefined : "กด ทดสอบการเชื่อมต่อ เพื่อโหลดรายการคลังเอกสาร"}
      >
        <select
          id="ms-drive"
          className={inputBase}
          value={form.driveId}
          onChange={(e) => set("driveId", e.target.value)}
          disabled={!drives.length}
        >
          <option value="">— เลือกคลังเอกสาร —</option>
          {drives.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </Field>
      )}
      <p className="text-sm text-[#53696b] sm:col-span-2">
        Root path และโฟลเดอร์ของเอกสารแต่ละประเภท ตั้งที่แท็บ{" "}
        <Link href="/ab-admin/settings/storage" className="font-medium text-[#008080] underline">ตั้งค่าการจัดเก็บข้อมูล</Link>
      </p>

      {/* ผลการทดสอบ */}
      {test && (
        <div
          role="status"
          className={`rounded-lg px-4 py-3 text-sm sm:col-span-2 ${test.ok ? "bg-[#e3f4e8] text-[#1b6e3c]" : "bg-[#fdecea] text-[#b3261e]"}`}
        >
          {test.ok ? (
            <>
              <p className="font-medium">
                {form.storage === "onedrive" ? `เชื่อมต่อได้ — ${test.site?.name}` : `เชื่อมต่อได้ — ไซต์ “${test.site?.name}”`}
              </p>
              <p className="mt-0.5">
                {form.storage === "onedrive"
                  ? "เปิดใช้งาน แล้วกดบันทึก"
                  : <>พบคลังเอกสาร {test.drives?.length ?? 0} รายการ{form.driveId ? "" : " — เลือกคลังเอกสาร แล้วกดบันทึก"}</>}
                {test.folderUrl && (
                  <>
                    {" · "}
                    <a href={test.folderUrl} target="_blank" rel="noreferrer" className="underline">
                      เปิดโฟลเดอร์
                    </a>
                  </>
                )}
              </p>
            </>
          ) : (
            <p>{test.message}</p>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
        <button type="button" className={btnGhost} onClick={runTest}>
          {busy === "test" ? "กำลังทดสอบ..." : "ทดสอบการเชื่อมต่อ"}
        </button>
        <button
          type="button"
          onClick={save}
          disabled={!dirty}
          className="h-10 rounded-lg bg-[#008080] px-5 text-sm font-semibold text-white hover:bg-[#006666] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/40 disabled:cursor-not-allowed disabled:bg-[#8fc7c7]"
        >
          {busy === "save" ? "กำลังตรวจและบันทึก..." : "บันทึกการเชื่อมต่อ"}
        </button>
        {notice && (
          <p role="status" className={`text-sm ${notice.ok ? "text-[#1b6e3c]" : "text-[#b3261e]"}`}>
            {notice.text}
          </p>
        )}
      </div>

    </fieldset>
  );
}
