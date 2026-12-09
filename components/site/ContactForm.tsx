"use client";

import { useEffect, useRef, useState } from "react";
import { ENQUIRY_LIMITS } from "@/lib/enquiries";
import { Lucide } from "./icons";

// แบบฟอร์มสอบถาม หน้าติดต่อเรา → ส่งไป /api/contact (บันทึกในหลังบ้าน > ข้อความติดต่อ)
const c = { "data-astro-cid-3dsyqeef": "" };
const input =
  "w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 focus:outline-none focus:border-[#008080] transition-all";
const label = "block text-sm font-semibold text-slate-700 mb-2";

export type ContactFormTexts = {
  title: string;
  text: string;
  name: string;
  phone: string;
  topic: string;
  topicPlaceholder: string;
  topics: string[];
  message: string;
  files: string;
  filesHint: string;
  filesLimit: string;
  largeFiles: string;
  submit: string;
  sending: string;
  success: string;
  error: string;
  remove: string;
  fileError: string;
  productPrefix: string;
  servicePrefix: string;
};

const toBase64 = (f: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(f);
  });

// Cloudflare Turnstile (ไม่บังคับ): แสดง widget เมื่อตั้ง NEXT_PUBLIC_TURNSTILE_SITE_KEY ตอน build
// (เซิร์ฟเวอร์ตรวจ token เมื่อตั้ง TURNSTILE_SECRET_KEY — ดู lib/site/turnstile.ts) ไม่ตั้ง = ไม่มี widget
const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
const TURNSTILE_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
type Turnstile = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id?: string) => void;
  remove: (id: string) => void;
};
const turnstileApi = () => (window as Window & { turnstile?: Turnstile }).turnstile;

function loadTurnstile(): Promise<Turnstile> {
  return new Promise((resolve, reject) => {
    const ready = turnstileApi();
    if (ready) return resolve(ready);
    let el = document.getElementById("cf-turnstile-script") as HTMLScriptElement | null;
    if (!el) {
      el = document.createElement("script");
      el.id = "cf-turnstile-script";
      el.src = TURNSTILE_SRC;
      el.async = true;
      document.head.appendChild(el);
    }
    el.addEventListener("load", () => (turnstileApi() ? resolve(turnstileApi()!) : reject(new Error("turnstile"))), { once: true });
    el.addEventListener("error", () => reject(new Error("turnstile")), { once: true });
  });
}

export type ContactPrivacy = { text: string; link: string; href: string };

const MB = (n: number) => Math.floor(n / 1024 / 1024);
// ไฟล์รวมใหญ่เกินที่เซิร์ฟเวอร์/nginx รับ (HTTP 413) — แสดงขนาดที่รับได้จริงจาก ENQUIRY_LIMITS
const tooLarge = (locale: string) =>
  locale === "en"
    ? `Attachments are too large (up to ${MB(ENQUIRY_LIMITS.maxFileBytes)} MB per file, ${MB(ENQUIRY_LIMITS.maxTotalBytes)} MB in total). Please remove some files, or send large files via LINE or email.`
    : `ไฟล์แนบมีขนาดใหญ่เกินกำหนด (ไม่เกิน ${MB(ENQUIRY_LIMITS.maxFileBytes)} MB ต่อไฟล์ และรวมไม่เกิน ${MB(ENQUIRY_LIMITS.maxTotalBytes)} MB) กรุณาลดจำนวนไฟล์ หรือส่งไฟล์ใหญ่ทาง LINE หรืออีเมล`;

const size = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`);

export default function ContactForm({ t, locale, privacy }: { t: ContactFormTexts; locale: string; privacy?: ContactPrivacy }) {
  const [files, setFiles] = useState<File[]>([]);
  const [captcha, setCaptcha] = useState("");
  const captchaBox = useRef<HTMLDivElement>(null);
  const captchaId = useRef<string | null>(null);
  const [fileStatus, setFileStatus] = useState("");
  const [status, setStatus] = useState<{ kind: "sending" | "ok" | "error"; text: string } | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);

  // มาจากปุ่ม "สอบถามสินค้า" (?product=<Part No.>) หรือ "สอบถามบริการนี้" (?service=<รหัส>) → เติมข้อความให้
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const part = q.get("product")?.trim().slice(0, 60);
    const service = q.get("service")?.trim().slice(0, 60);
    const text = part ? `${t.productPrefix} ${part}\n` : service ? `${t.servicePrefix} ${service}\n` : "";
    if (text && messageRef.current && !messageRef.current.value) messageRef.current.value = text;
  }, [t.productPrefix, t.servicePrefix]);

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return;
    let cancelled = false;
    loadTurnstile()
      .then((ts) => {
        if (cancelled || !captchaBox.current || captchaId.current) return;
        captchaId.current = ts.render(captchaBox.current, {
          sitekey: TURNSTILE_SITE_KEY,
          action: "contact", // ต้องตรงกับ TURNSTILE_ACTION ใน lib/site/turnstile.ts (เซิร์ฟเวอร์ตรวจ)
          language: locale === "en" ? "en" : "th",
          callback: (token: string) => setCaptcha(token),
          "expired-callback": () => setCaptcha(""),
          "error-callback": () => setCaptcha(""),
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      const id = captchaId.current;
      captchaId.current = null;
      if (id) turnstileApi()?.remove(id);
    };
  }, [locale]);

  function addFiles(list: FileList | null) {
    const next = [...files];
    let rejected = false;
    let oversize = false;
    for (const f of Array.from(list ?? [])) {
      const type = f.type || (/\.mov$/i.test(f.name) ? "video/quicktime" : "");
      const total = next.reduce((s, x) => s + x.size, 0) + f.size;
      if (!ENQUIRY_LIMITS.types.includes(type) || next.length >= ENQUIRY_LIMITS.maxFiles) {
        rejected = true;
        continue;
      }
      if (f.size > ENQUIRY_LIMITS.maxFileBytes || total > ENQUIRY_LIMITS.maxTotalBytes) {
        oversize = true;
        continue;
      }
      next.push(f);
    }
    setFiles(next);
    setFileStatus(oversize ? tooLarge(locale) : rejected ? t.fileError : "");
    if (picker.current) picker.current.value = "";
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setStatus({ kind: "sending", text: t.sending });
    try {
      const attachments = await Promise.all(
        files.map(async (f) => ({ name: f.name, type: f.type || "video/quicktime", data: await toBase64(f) }))
      );
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fd.get("name"),
          phone: fd.get("phone"),
          topic: fd.get("topic"),
          message: fd.get("message"),
          website: fd.get("website"),
          turnstileToken: captcha,
          locale,
          attachments,
        }),
      });
      if (res.status === 413) {
        // body ใหญ่เกิน (ทั้งจากเซิร์ฟเวอร์เองหรือ nginx ซึ่งตอบเป็น HTML) → บอกขนาดที่รับได้
        setStatus({ kind: "error", text: tooLarge(locale) });
        return;
      }
      const json = await res.json().catch(() => null);
      if ((res.status === 429 || res.status === 503) && typeof json?.message === "string") {
        // ถูกจำกัดจำนวน / ระบบยืนยันตัวตนตั้งค่าไม่ครบ: แสดงข้อความจากเซิร์ฟเวอร์ (แนะนำให้โทร/LINE แทน)
        setStatus({ kind: "error", text: json.message });
        return;
      }
      if (!res.ok || !json?.ok) throw new Error();
      form.reset();
      setFiles([]);
      // รับข้อความแล้วแต่ไม่ได้เก็บไฟล์แนบ (พื้นที่เก็บไฟล์เต็ม) → แจ้งให้ส่งไฟล์ทาง LINE/อีเมล
      setStatus({ kind: "ok", text: json.filesDropped && typeof json.message === "string" ? json.message : t.success });
    } catch {
      setStatus({ kind: "error", text: t.error });
    } finally {
      // token ใช้ได้ครั้งเดียว → ขอใหม่ทุกครั้งที่ส่ง
      if (captchaId.current) {
        turnstileApi()?.reset(captchaId.current);
        setCaptcha("");
      }
    }
  }

  const statusCls =
    status?.kind === "ok"
      ? "bg-emerald-50 text-emerald-800"
      : status?.kind === "error"
        ? "bg-red-50 text-red-700"
        : "bg-slate-100 text-slate-700";

  return (
    <form id="contact-form" className="p-5 sm:p-7 rounded-2xl border border-slate-200 bg-white space-y-6 shadow-sm" onSubmit={submit} {...c}>
      <h2 className="text-xl font-bold text-slate-900" {...c}>
        {t.title}
      </h2>
      <p className="text-sm text-slate-600" {...c}>
        {t.text}
      </p>
      <div className="space-y-4" {...c}>
        <div {...c}>
          <label htmlFor="contact-name" className={label} {...c}>
            {t.name}
          </label>
          <input type="text" id="contact-name" name="name" required maxLength={200} className={input} {...c} />
        </div>
        <div {...c}>
          <label htmlFor="contact-phone" className={label} {...c}>
            {t.phone}
          </label>
          <input
            type="tel"
            id="contact-phone"
            name="phone"
            autoComplete="tel"
            required
            maxLength={30}
            pattern="[+0-9][0-9 ()\-]{5,30}"
            className={input}
            {...c}
          />
        </div>
        {t.topics.length > 0 && (
          <div {...c}>
            <label htmlFor="contact-topic" className={label} {...c}>
              {t.topic}
            </label>
            <select id="contact-topic" name="topic" defaultValue="" className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm" {...c}>
              <option value="" {...c}>
                {t.topicPlaceholder}
              </option>
              {t.topics.map((x) => (
                <option key={x} value={x} {...c}>
                  {x}
                </option>
              ))}
            </select>
          </div>
        )}
        <div {...c}>
          <label htmlFor="contact-message" className={label} {...c}>
            {t.message}
          </label>
          <textarea ref={messageRef} id="contact-message" name="message" maxLength={4500} rows={6} required className={`${input} resize-y`} {...c} />
        </div>
        {/* ช่องดักบอต: คนทั่วไปมองไม่เห็น */}
        <div className="absolute -left-[9999px]" aria-hidden="true" {...c}>
          <label {...c}>
            Website <input type="text" name="website" tabIndex={-1} autoComplete="off" {...c} />
          </label>
        </div>
      </div>
      <div {...c}>
        <label htmlFor="contact-files" className={label} {...c}>
          {t.files}
        </label>
        <div
          id="contact-file-drop"
          className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-5 text-center"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            addFiles(e.dataTransfer.files);
          }}
          {...c}
        >
          <input
            ref={picker}
            id="contact-files"
            type="file"
            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime,.mov"
            multiple
            className="block w-full text-sm"
            onChange={(e) => addFiles(e.target.files)}
            {...c}
          />
          {t.filesHint && (
            <p className="text-sm text-slate-500 mt-3" {...c}>
              {t.filesHint}
            </p>
          )}
        </div>
        {t.filesLimit && (
          <p className="text-xs text-slate-500 mt-2" {...c}>
            {t.filesLimit}
          </p>
        )}
        <div id="contact-file-list" className="space-y-3 mt-4" {...c}>
          {files.map((f, i) => (
            <div key={`${f.name}-${i}`} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm" {...c}>
              <span className="min-w-0 truncate text-slate-700" {...c}>
                {f.name} <span className="text-slate-400">({size(f.size)})</span>
              </span>
              <button type="button" className="shrink-0 text-[#008080] font-semibold" onClick={() => setFiles(files.filter((_, j) => j !== i))} {...c}>
                {t.remove}
              </button>
            </div>
          ))}
        </div>
        <p id="contact-file-status" className="text-sm text-slate-600 mt-2" role="status" aria-live="polite" {...c}>
          {fileStatus}
        </p>
      </div>
      {t.largeFiles && (
        <p className="text-sm text-slate-500" {...c}>
          {t.largeFiles}
        </p>
      )}
      {privacy && (
        // แจ้งการเก็บข้อมูลส่วนบุคคล (PDPA ม.23) ก่อนส่ง
        <p className="text-xs leading-relaxed text-slate-500" {...c}>
          {privacy.text}{" "}
          <a href={privacy.href} className="text-[#008080] underline underline-offset-2" {...c}>
            {privacy.link}
          </a>
        </p>
      )}
      {TURNSTILE_SITE_KEY && <div ref={captchaBox} className="min-h-[65px]" {...c} />}
      <button
        type="submit"
        disabled={status?.kind === "sending" || Boolean(TURNSTILE_SITE_KEY && !captcha)}
        className="w-full py-3 rounded-xl bg-[#008080] hover:bg-[#006666] text-white font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-60"
        {...c}
      >
        <Lucide name="send" cid="3dsyqeef" className="w-4 h-4" />
        {status?.kind === "sending" ? t.sending : t.submit}
      </button>
      <p id="form-status" className={status ? `rounded-xl px-4 py-3 text-sm ${statusCls}` : "hidden"} role="status" aria-live="polite" {...c}>
        {status?.text}
      </p>
    </form>
  );
}
