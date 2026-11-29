import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // ไม่บังคับตอน prisma generate (ไม่ต่อฐานข้อมูล) แต่ migrate/seed ต้องมีค่า
    // ค่ามาจาก .env.dev / .env.prod ผ่าน npm run db:* (ดู package.json)
    url: process.env.DATABASE_URL ?? "",
  },
});
