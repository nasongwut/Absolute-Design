import "dotenv/config";
import { defineConfig } from "prisma/config";

// คำสั่ง prisma (migrate, studio) ต้องต่อฐานข้อมูลแบบตรง ไม่ผ่าน connection pooler
// เพราะ migrate ต้องถือ advisory lock ตลอดการทำงาน (ผ่าน pooler จะ timeout: P1002)
// - ตั้ง DIRECT_URL เองได้ (ถ้ามี)
// - ไม่ตั้ง: ใช้ DATABASE_URL โดยตัด "-pooler" ออกจากชื่อโฮสต์ของ Neon ให้อัตโนมัติ
// ตัวแอปยังใช้ DATABASE_URL (ผ่าน pooler) ตามเดิม
function directUrl() {
  const direct = process.env.DIRECT_URL?.trim();
  if (direct) return direct;
  const url = process.env.DATABASE_URL?.trim() ?? "";
  if (!url) return "";
  try {
    const u = new URL(url);
    if (u.hostname.endsWith(".neon.tech") && u.hostname.includes("-pooler.")) {
      u.hostname = u.hostname.replace("-pooler.", ".");
      return u.toString();
    }
  } catch {
    // รูปแบบ URL ไม่ถูกต้อง ใช้ค่าเดิมให้ prisma แจ้ง error เอง
  }
  return url;
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // ไม่บังคับตอน prisma generate (ไม่ต่อฐานข้อมูล) แต่ migrate/seed ต้องมีค่า
    // ค่ามาจาก .env.dev / .env.prod ผ่าน npm run db:* (ดู package.json)
    url: directUrl(),
  },
});
