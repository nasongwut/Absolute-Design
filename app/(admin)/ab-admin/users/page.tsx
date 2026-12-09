"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { adminFont as plex } from "@/components/admin/font";
import {
  ACTIONS,
  MODULES,
  ROLES,
  ROLE_KEYS,
  clonePerms,
  matchRole,
  type Action,
  type AdminUser,
  type ModuleKey,
  type Permissions,
  type RoleKey,
} from "@/lib/permissions";


type Form = {
  name: string;
  email: string;
  role: RoleKey;
  status: AdminUser["status"];
  permissions: Permissions;
  password: string; // ว่าง = ไม่เปลี่ยนรหัสผ่าน
  currentPassword: string; // ใช้เมื่อเปลี่ยนอีเมล/รหัสผ่านของบัญชีตัวเอง
};

const blank: Form = {
  name: "",
  email: "",
  password: "",
  currentPassword: "",
  role: "viewer",
  status: "active",
  permissions: clonePerms(ROLES.viewer.permissions),
};

const roleBadge: Record<RoleKey, string> = {
  owner: "bg-[#064f4f] text-white",
  manager: "bg-[#dfeafb] text-[#006666]",
  staff: "bg-[#ddf3e5] text-[#1b6e3c]",
  viewer: "bg-[#eceff1] text-[#3d5456]",
  custom: "bg-[#fff4d6] text-[#7a5300]",
};

const inputCls =
  "h-11 w-full rounded-lg border border-[#c4d7d7] bg-white px-3.5 text-[#10292b] placeholder:text-[#8aa0a2] " +
  "focus-visible:border-[#008080] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/30";

const fmtDate = new Intl.DateTimeFormat("th-TH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Bangkok",
});

async function fetchUsers(): Promise<AdminUser[]> {
  const res = await fetch("/api/admin/users");
  if (res.status === 403) throw new Error("ไม่มีสิทธิ์ดูรายชื่อผู้ใช้งาน");
  if (!res.ok) throw new Error("load failed");
  return res.json();
}

export default function UsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleKey | "all">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | AdminUser["status"]>("all");

  const [editing, setEditing] = useState<AdminUser | "new" | null>(null);
  const [form, setForm] = useState<Form>(blank);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  const loadError = { ok: false, text: "โหลดรายชื่อผู้ใช้งานไม่สำเร็จ" };
  async function load() {
    try {
      setUsers(await fetchUsers());
    } catch {
      setNotice(loadError);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    fetchUsers()
      .then(setUsers)
      .catch((e: Error) =>
        setNotice({ ok: false, text: e.message === "load failed" ? "โหลดรายชื่อผู้ใช้งานไม่สำเร็จ" : e.message })
      )
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return users.filter(
      (u) =>
        (!s || u.name.toLowerCase().includes(s) || u.email.includes(s)) &&
        (roleFilter === "all" || u.role === roleFilter) &&
        (statusFilter === "all" || u.status === statusFilter)
    );
  }, [users, q, roleFilter, statusFilter]);

  const filtering = q || roleFilter !== "all" || statusFilter !== "all";

  // ---- ลิ้นชักแก้ไข ----
  function openNew() {
    setForm({ ...blank, permissions: clonePerms(blank.permissions) });
    setFormError("");
    setEditing("new");
  }
  function openEdit(u: AdminUser) {
    setForm({
      name: u.name,
      email: u.email,
      role: u.role,
      status: u.status,
      permissions: clonePerms(u.permissions),
      password: "",
      currentPassword: "",
    });
    setFormError("");
    setEditing(u);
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

  function pickRole(role: RoleKey) {
    setForm((f) => ({
      ...f,
      role,
      permissions: role === "custom" ? f.permissions : clonePerms(ROLES[role].permissions),
    }));
  }

  function setPerms(next: Permissions) {
    setForm((f) => ({ ...f, permissions: next, role: matchRole(next) }));
  }

  function toggle(mod: ModuleKey, action: Action, on: boolean) {
    const cur = new Set(form.permissions[mod] ?? []);
    if (on) {
      cur.add(action);
      cur.add("view"); // เพิ่ม/แก้ไข/ลบ ต้องดูได้ด้วย
    } else if (action === "view") {
      cur.clear(); // ไม่มีสิทธิ์ดู = ไม่มีสิทธิ์อื่นในเมนูนี้
    } else {
      cur.delete(action);
    }
    const list = ACTIONS.map((a) => a.key).filter((a) => cur.has(a));
    const next = clonePerms(form.permissions);
    if (list.length) next[mod] = list;
    else delete next[mod];
    setPerms(next);
  }

  function toggleRow(mod: ModuleKey, allowed: readonly Action[]) {
    const cur = form.permissions[mod] ?? [];
    const next = clonePerms(form.permissions);
    if (cur.length === allowed.length) delete next[mod];
    else next[mod] = [...allowed];
    setPerms(next);
  }

  // แก้บัญชีตัวเองแล้วเปลี่ยนอีเมลหรือรหัสผ่าน → ต้องยืนยันรหัสผ่านปัจจุบัน
  const needCurrent =
    editing !== null &&
    editing !== "new" &&
    editing.isSelf === true &&
    (form.password !== "" || form.email.trim().toLowerCase() !== editing.email);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    if (!form.name.trim()) return setFormError("กรุณากรอกชื่อ-นามสกุล");
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return setFormError("รูปแบบอีเมลไม่ถูกต้อง");
    if (form.password && form.password.length < 8)
      return setFormError("รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร");
    if (needCurrent && !form.currentPassword)
      return setFormError("กรุณากรอกรหัสผ่านปัจจุบันเพื่อยืนยันการเปลี่ยนอีเมลหรือรหัสผ่าน");

    setSaving(true);
    try {
      const isNew = editing === "new";
      const res = await fetch(
        isNew ? "/api/admin/users" : `/api/admin/users/${(editing as AdminUser).id}`,
        {
          method: isNew ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            needCurrent ? form : { ...form, currentPassword: undefined }
          ),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setFormError(data.message ?? "บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง");
      await load();
      setEditing(null);
      setNotice({ ok: true, text: isNew ? "เพิ่มผู้ใช้งานแล้ว" : "บันทึกการเปลี่ยนแปลงแล้ว" });
    } catch {
      setFormError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองอีกครั้ง");
    } finally {
      setSaving(false);
    }
  }

  async function remove(u: AdminUser) {
    if (!window.confirm(`ลบผู้ใช้งาน ${u.name} ออกจากระบบ?`)) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setFormError(data.message ?? "ลบไม่สำเร็จ");
      await load();
      setEditing(null);
      setNotice({ ok: true, text: `ลบ ${u.name} แล้ว` });
    } finally {
      setSaving(false);
    }
  }

  const activeCount = users.filter((u) => u.status === "active").length;

  return (
    <main className={`${plex.className} min-h-dvh text-[#10292b]`}>
      <div className="mx-auto max-w-6xl px-5 pb-16 pt-8 md:px-8 md:pt-10">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold">ผู้ใช้งานและสิทธิ์</h1>
            <p className="mt-2 text-[#53696b]">
              {loading
                ? "กำลังโหลด..."
                : `ผู้ใช้งานทั้งหมด ${users.length} คน เปิดใช้งานอยู่ ${activeCount} คน`}
            </p>
          </div>
          <button
            type="button"
            onClick={openNew}
            className="h-11 rounded-lg bg-[#008080] px-5 font-semibold text-white hover:bg-[#006666] shadow-[0_6px_16px_-8px_rgba(0,128,128,0.7)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/40"
          >
            เพิ่มผู้ใช้งาน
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

        {/* ตัวกรอง */}
        <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto_auto]">
          <input
            type="search"
            aria-label="ค้นหาผู้ใช้งาน"
            placeholder="ค้นหาชื่อหรืออีเมล"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className={inputCls}
          />
          <select
            aria-label="กรองตามบทบาท"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as RoleKey | "all")}
            className={`${inputCls} sm:w-44`}
          >
            <option value="all">ทุกบทบาท</option>
            {ROLE_KEYS.map((k) => (
              <option key={k} value={k}>
                {ROLES[k].label}
              </option>
            ))}
          </select>
          <select
            aria-label="กรองตามสถานะ"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | AdminUser["status"])}
            className={`${inputCls} sm:w-40`}
          >
            <option value="all">ทุกสถานะ</option>
            <option value="active">ใช้งานอยู่</option>
            <option value="suspended">ระงับการใช้งาน</option>
          </select>
        </div>

        {/* ตารางผู้ใช้งาน */}
        <div className="overflow-x-auto rounded-2xl border border-[#d4e3e3] bg-white shadow-[0_1px_3px_rgba(16,41,43,0.06)]">
          <table className="w-full min-w-[46rem] text-left">
            <thead>
              <tr className="border-b border-[#d4e3e3] bg-[#f6fbfb] text-sm text-[#53696b]">
                <th scope="col" className="px-4 py-3 font-medium">ผู้ใช้งาน</th>
                <th scope="col" className="px-4 py-3 font-medium">บทบาท</th>
                <th scope="col" className="px-4 py-3 font-medium">เมนูที่เข้าถึงได้</th>
                <th scope="col" className="px-4 py-3 font-medium">สถานะ</th>
                <th scope="col" className="px-4 py-3 font-medium">เข้าสู่ระบบล่าสุด</th>
                <th scope="col" className="px-4 py-3"><span className="sr-only">จัดการ</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e3eded]">
              {filtered.map((u) => {
                const n = MODULES.filter((m) => u.permissions[m.key]?.length).length;
                return (
                  <tr key={u.id} className={u.status === "suspended" ? "text-[#667c7e]" : ""}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span
                          aria-hidden="true"
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#dcebeb] font-semibold text-[#064f4f]"
                        >
                          {u.name.trim().charAt(0)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#10292b]">{u.name}</p>
                          <p className="truncate text-sm text-[#53696b]">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-block rounded px-2 py-0.5 text-sm ${roleBadge[u.role]}`}>
                        {ROLES[u.role].label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm tabular-nums">
                      {n} จาก {MODULES.length} เมนู
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {u.status === "active" ? (
                        <span className="text-[#1b6e3c]">ใช้งานอยู่</span>
                      ) : (
                        <span className="text-[#b3261e]">ระงับการใช้งาน</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm text-[#53696b]">
                      {u.lastLogin ? fmtDate.format(new Date(u.lastLogin)) : "ยังไม่เคยเข้าสู่ระบบ"}
                      {!u.hasPassword && (
                        <span className="mt-0.5 block text-[#7a5300]">ยังไม่ได้ตั้งรหัสผ่าน</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEdit(u)}
                        className="h-9 rounded-lg border border-[#c4d7d7] px-3 text-sm font-medium text-[#10292b] hover:bg-[#f3f9f9] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#008080]/30"
                      >
                        จัดการสิทธิ์
                      </button>
                    </td>
                  </tr>
                );
              })}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-[#53696b]">
                    <p>{filtering ? "ไม่พบผู้ใช้งานที่ตรงกับตัวกรอง" : "ยังไม่มีผู้ใช้งาน"}</p>
                    {filtering && (
                      <button
                        type="button"
                        onClick={() => {
                          setQ("");
                          setRoleFilter("all");
                          setStatusFilter("all");
                        }}
                        className="mt-2 text-sm font-medium text-[#008080] hover:underline"
                      >
                        ล้างตัวกรอง
                      </button>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ลิ้นชักเพิ่ม/แก้ไขผู้ใช้งานและสิทธิ์ */}
      {editing && (
        <div className="fixed inset-0 z-50">
          <button
            type="button"
            aria-label="ปิดหน้าต่าง"
            onClick={closeDrawer}
            className="absolute inset-0 bg-black/50"
          />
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
                {editing === "new" ? "เพิ่มผู้ใช้งาน" : "จัดการสิทธิ์ผู้ใช้งาน"}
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
                <div
                  role="alert"
                  className="mb-5 rounded-lg border border-[#f2b8b5] bg-[#fdecea] px-3.5 py-3 text-sm text-[#b3261e]"
                >
                  {formError}
                </div>
              )}

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="flex flex-col sm:col-span-2">
                  <label htmlFor="u-name" className="mb-1.5 text-sm font-medium">ชื่อ-นามสกุล</label>
                  <input
                    id="u-name"
                    ref={nameRef}
                    className={inputCls}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>
                <div className="flex flex-col">
                  <label htmlFor="u-email" className="mb-1.5 text-sm font-medium">อีเมล</label>
                  <input
                    id="u-email"
                    type="email"
                    className={inputCls}
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>
                <div className="flex flex-col">
                  <label htmlFor="u-status" className="mb-1.5 text-sm font-medium">สถานะ</label>
                  <select
                    id="u-status"
                    className={inputCls}
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as AdminUser["status"] })
                    }
                  >
                    <option value="active">ใช้งานอยู่</option>
                    <option value="suspended">ระงับการใช้งาน</option>
                  </select>
                </div>
                <div className="flex flex-col sm:col-span-2">
                  <label htmlFor="u-password" className="mb-1.5 text-sm font-medium">
                    {editing === "new" || !editing.hasPassword ? "ตั้งรหัสผ่าน" : "ตั้งรหัสผ่านใหม่"}
                  </label>
                  <input
                    id="u-password"
                    type="password"
                    autoComplete="new-password"
                    className={inputCls}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    aria-describedby="u-password-hint"
                  />
                  <p id="u-password-hint" className="mt-1.5 text-sm text-[#53696b]">
                    {editing !== "new" && editing.hasPassword
                      ? "เว้นว่างไว้ถ้าไม่ต้องการเปลี่ยน เปลี่ยนแล้วผู้ใช้จะถูกออกจากระบบทุกเครื่อง"
                      : "อย่างน้อย 8 ตัวอักษร ถ้าเว้นว่าง ผู้ใช้จะยังเข้าสู่ระบบไม่ได้"}
                  </p>
                </div>
                {needCurrent && (
                  <div className="flex flex-col sm:col-span-2">
                    <label htmlFor="u-current-password" className="mb-1.5 text-sm font-medium">
                      รหัสผ่านปัจจุบันของคุณ
                    </label>
                    <input
                      id="u-current-password"
                      type="password"
                      autoComplete="current-password"
                      className={inputCls}
                      value={form.currentPassword}
                      onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
                      aria-describedby="u-current-password-hint"
                    />
                    <p id="u-current-password-hint" className="mt-1.5 text-sm text-[#53696b]">
                      เปลี่ยนอีเมลหรือรหัสผ่านของบัญชีตัวเอง ต้องยืนยันด้วยรหัสผ่านปัจจุบัน
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-8 border-t border-[#d4e3e3] pt-6">
                <div className="flex flex-col">
                  <label htmlFor="u-role" className="mb-1.5 text-sm font-medium">บทบาท</label>
                  <select
                    id="u-role"
                    className={inputCls}
                    value={form.role}
                    onChange={(e) => pickRole(e.target.value as RoleKey)}
                  >
                    {ROLE_KEYS.map((k) => (
                      <option key={k} value={k}>
                        {ROLES[k].label}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1.5 text-sm text-[#53696b]">{ROLES[form.role].desc}</p>
                </div>

                <h3 className="mb-2 mt-6 text-sm font-medium">สิทธิ์รายเมนู</h3>
                <div className="overflow-x-auto rounded-lg border border-[#d4e3e3]">
                  <table className="w-full min-w-[30rem] text-left">
                    <thead>
                      <tr className="border-b border-[#d4e3e3] bg-[#f3f9f9] text-sm text-[#53696b]">
                        <th scope="col" className="px-4 py-2.5 font-medium">เมนู</th>
                        {ACTIONS.map((a) => (
                          <th key={a.key} scope="col" className="px-2 py-2.5 text-center font-medium">
                            {a.label}
                          </th>
                        ))}
                        <th scope="col" className="px-2 py-2.5 text-center font-medium">ทั้งหมด</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e3eded]">
                      {MODULES.map((m) => {
                        const cur = form.permissions[m.key] ?? [];
                        const allowed = m.actions as readonly Action[];
                        return (
                          <tr key={m.key}>
                            <th scope="row" className="px-4 py-3 text-left font-normal">{m.label}</th>
                            {ACTIONS.map((a) => (
                              <td key={a.key} className="px-2 py-3 text-center">
                                {allowed.includes(a.key) ? (
                                  <input
                                    type="checkbox"
                                    aria-label={`${m.label}: ${a.label}`}
                                    checked={cur.includes(a.key)}
                                    onChange={(e) => toggle(m.key, a.key, e.target.checked)}
                                    className="h-5 w-5 accent-[#008080]"
                                  />
                                ) : (
                                  <span aria-hidden="true" className="text-[#b5cfcf]">–</span>
                                )}
                              </td>
                            ))}
                            <td className="px-2 py-3 text-center">
                              <input
                                type="checkbox"
                                aria-label={`${m.label}: ทุกสิทธิ์`}
                                checked={cur.length === allowed.length}
                                onChange={() => toggleRow(m.key, allowed)}
                                className="h-5 w-5 accent-[#008080]"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="mt-2 text-sm text-[#53696b]">
                  ต้องมีสิทธิ์ “ดู” จึงจะเพิ่ม แก้ไข หรือลบในเมนูนั้นได้ และเมื่อปรับสิทธิ์เอง บทบาทจะเปลี่ยนเป็น “กำหนดเอง” โดยอัตโนมัติ
                </p>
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
                  ลบผู้ใช้งาน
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
