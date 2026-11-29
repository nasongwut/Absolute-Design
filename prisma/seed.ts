import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { ROLES } from "../lib/permissions";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  const email = (process.env.ADMIN_EMAIL ?? "admin@example.com").toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!password) throw new Error("กรุณาตั้งค่า ADMIN_PASSWORD ใน .env ก่อนรัน seed");

  // เจ้าของระบบคนแรก
  await prisma.adminUser.upsert({
    where: { email },
    update: {},
    create: {
      name: "เจ้าของระบบ",
      email,
      passwordHash: await bcrypt.hash(password, 12),
      role: "owner",
      permissions: ROLES.owner.permissions,
    },
  });

  // แถวตั้งค่าบริษัท (มีแถวเดียว)
  await prisma.companySetting.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });

  // สินค้าตัวอย่าง
  const products = [
    { sku: "DESK-120", name: "โต๊ะทำงานไม้โอ๊ค 120 ซม.", price: 2490, stock: 18 },
    { sku: "CHAIR-ERGO", name: "เก้าอี้ทำงาน Ergo", price: 4990, stock: 7 },
    { sku: "LAMP-LED", name: "โคมไฟตั้งโต๊ะ LED", price: 890, stock: 42 },
    { sku: "STAND-ALU", name: "ที่วางโน้ตบุ๊กอลูมิเนียม", price: 1290, stock: 25 },
  ];
  for (const p of products) {
    await prisma.product.upsert({ where: { sku: p.sku }, update: {}, create: p });
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
