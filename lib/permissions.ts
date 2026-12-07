// ข้อมูลสิทธิ์และชนิดข้อมูลผู้ใช้ ใช้ร่วมกันทั้งฝั่งหน้าเว็บและ API

export const ACTIONS = [
  { key: "view", label: "ดู" },
  { key: "create", label: "เพิ่ม" },
  { key: "edit", label: "แก้ไข" },
  { key: "delete", label: "ลบ" },
] as const;
export type Action = (typeof ACTIONS)[number]["key"];

export const MODULES = [
  { key: "overview", label: "ภาพรวม", actions: ["view"] },
  { key: "orders", label: "คำสั่งซื้อ", actions: ["view", "create", "edit", "delete"] },
  { key: "products", label: "สินค้า", actions: ["view", "create", "edit", "delete"] },
  { key: "services", label: "บริการ", actions: ["view", "create", "edit", "delete"] },
  { key: "contents", label: "เนื้อหา", actions: ["view", "create", "edit", "delete"] },
  { key: "website", label: "หน้าเว็บไซต์และผลงาน", actions: ["view", "create", "edit", "delete"] },
  { key: "enquiries", label: "ข้อความติดต่อ", actions: ["view", "edit", "delete"] },
  { key: "users", label: "ผู้ใช้งานและสิทธิ์", actions: ["view", "create", "edit", "delete"] },
  { key: "company", label: "ตั้งค่าบริษัท", actions: ["view", "edit"] },
  { key: "control", label: "ระบบควบคุมบริษัท", actions: ["view", "create", "edit", "delete"] },
] as const satisfies readonly { key: string; label: string; actions: readonly Action[] }[];
export type ModuleKey = (typeof MODULES)[number]["key"];

export type Permissions = Partial<Record<ModuleKey, Action[]>>;

export type RoleKey = "owner" | "manager" | "staff" | "viewer" | "custom";

const all: Permissions = Object.fromEntries(
  MODULES.map((m) => [m.key, [...m.actions]])
) as Permissions;

export const ROLES: Record<
  RoleKey,
  { label: string; desc: string; permissions: Permissions }
> = {
  owner: {
    label: "เจ้าของระบบ",
    desc: "ทำได้ทุกอย่าง รวมถึงจัดการผู้ใช้งาน",
    permissions: all,
  },
  manager: {
    label: "ผู้จัดการ",
    desc: "จัดการคำสั่งซื้อ สินค้า บริการ และเนื้อหา ดูข้อมูลผู้ใช้งานและบริษัท",
    permissions: {
      overview: ["view"],
      orders: ["view", "create", "edit", "delete"],
      products: ["view", "create", "edit", "delete"],
      services: ["view", "create", "edit", "delete"],
      contents: ["view", "create", "edit", "delete"],
      website: ["view", "create", "edit", "delete"],
      enquiries: ["view", "edit", "delete"],
      users: ["view"],
      company: ["view"],
    },
  },
  staff: {
    label: "เจ้าหน้าที่",
    desc: "ดำเนินการคำสั่งซื้อ แก้ไขสินค้าและบริการ เขียนเนื้อหา",
    permissions: {
      overview: ["view"],
      orders: ["view", "create", "edit"],
      products: ["view", "edit"],
      services: ["view", "edit"],
      contents: ["view", "create", "edit"],
      website: ["view", "edit"],
      enquiries: ["view", "edit"],
    },
  },
  viewer: {
    label: "ผู้ดูข้อมูล",
    desc: "ดูได้อย่างเดียว แก้ไขไม่ได้",
    permissions: {
      overview: ["view"],
      orders: ["view"],
      products: ["view"],
      services: ["view"],
      contents: ["view"],
      website: ["view"],
      enquiries: ["view"],
    },
  },
  custom: {
    label: "กำหนดเอง",
    desc: "เลือกสิทธิ์รายเมนูด้วยตัวเอง",
    permissions: {},
  },
};

export const ROLE_KEYS = Object.keys(ROLES) as RoleKey[];

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: RoleKey;
  status: "active" | "suspended";
  permissions: Permissions;
  lastLogin: string | null;
  createdAt: string;
  hasPassword: boolean; // false = ยังไม่ได้ตั้งรหัสผ่าน (เข้าสู่ระบบไม่ได้)
};

export function clonePerms(p: Permissions): Permissions {
  return Object.fromEntries(
    Object.entries(p).map(([k, v]) => [k, [...(v ?? [])]])
  ) as Permissions;
}

/** ตัดค่าที่ไม่ถูกต้องออก และบังคับว่าถ้ามีสิทธิ์เพิ่ม/แก้ไข/ลบ ต้องมีสิทธิ์ "ดู" ด้วย */
export function sanitizePerms(input: unknown): Permissions {
  const out: Permissions = {};
  if (!input || typeof input !== "object") return out;
  for (const m of MODULES) {
    const raw = (input as Record<string, unknown>)[m.key];
    if (!Array.isArray(raw)) continue;
    const allowed = new Set<Action>(m.actions);
    const picked = new Set(raw.filter((a): a is Action => allowed.has(a as Action)));
    if (!picked.has("view")) continue; // ไม่มีสิทธิ์ดู = เข้าเมนูนี้ไม่ได้
    const list = ACTIONS.map((a) => a.key).filter((a) => picked.has(a));
    if (list.length) out[m.key] = list;
  }
  return out;
}

function same(a: Permissions, b: Permissions) {
  return MODULES.every((m) => {
    const x = [...(a[m.key] ?? [])].sort().join();
    const y = [...(b[m.key] ?? [])].sort().join();
    return x === y;
  });
}

/** หาว่าชุดสิทธิ์ตรงกับบทบาทสำเร็จรูปใดหรือไม่ ถ้าไม่ตรงเป็น "กำหนดเอง" */
export function matchRole(p: Permissions): RoleKey {
  for (const k of ["owner", "manager", "staff", "viewer"] as const) {
    if (same(p, ROLES[k].permissions)) return k;
  }
  return "custom";
}
