import { ROLES, clonePerms, type AdminUser } from "./permissions";

// ตัวอย่างเบื้องต้น: เก็บในหน่วยความจำ (รีสตาร์ทเซิร์ฟเวอร์แล้วข้อมูลหาย)
// ของจริงให้เปลี่ยนเป็นฐานข้อมูล และเก็บรหัสผ่านแบบแฮช (bcrypt/argon2)
function seed(): AdminUser[] {
  const mk = (
    id: string,
    name: string,
    email: string,
    role: "owner" | "manager" | "staff" | "viewer",
    status: AdminUser["status"],
    lastLogin: string | null
  ): AdminUser => ({
    id,
    name,
    email,
    role,
    status,
    permissions: clonePerms(ROLES[role].permissions),
    lastLogin,
    createdAt: "2026-01-15T03:00:00.000Z",
  });
  return [
    mk("u1", "อนุชา วงศ์สุวรรณ", "anucha@example.com", "owner", "active", "2026-11-29T06:40:00.000Z"),
    mk("u2", "กนกวรรณ ศรีสวัสดิ์", "kanokwan@example.com", "manager", "active", "2026-11-28T10:15:00.000Z"),
    mk("u3", "ธีรพงษ์ ใจเย็น", "teerapong@example.com", "staff", "active", "2026-11-27T02:05:00.000Z"),
    mk("u4", "พิมพ์ลดา รักษ์ดี", "pimlada@example.com", "viewer", "active", null),
    mk("u5", "สุรเชษฐ์ มั่นคง", "surachet@example.com", "staff", "suspended", "2026-10-02T08:30:00.000Z"),
  ];
}

const g = globalThis as unknown as { __adminUsers?: AdminUser[] };
export const users: AdminUser[] = (g.__adminUsers ??= seed());

export const countActiveOwners = () =>
  users.filter((u) => u.role === "owner" && u.status === "active").length;
