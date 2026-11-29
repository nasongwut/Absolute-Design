import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type OrderStatus, type PaymentMethod } from "../generated/prisma/client";
import { ROLES, type RoleKey } from "../lib/permissions";
import { defaultHours } from "../lib/business-hours";

// ข้อมูลเริ่มต้นและข้อมูลตัวอย่าง รันซ้ำได้ (ไม่สร้างซ้ำ ไม่ทับข้อมูลที่แก้ไขแล้ว)
// npx prisma db seed

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function seedUsers() {
  const email = (process.env.ADMIN_EMAIL ?? "admin@example.com").toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!password) throw new Error("กรุณาตั้งค่า ADMIN_PASSWORD ใน .env ก่อนรัน seed");
  if (password.length < 8) throw new Error("ADMIN_PASSWORD ต้องมีอย่างน้อย 8 ตัวอักษร");

  // เจ้าของระบบคนแรก (เข้าสู่ระบบด้วย ADMIN_EMAIL / ADMIN_PASSWORD)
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

  // ผู้ใช้ตัวอย่าง (ยังไม่มีรหัสผ่าน ตั้งได้ที่หน้าผู้ใช้งาน)
  const samples: [string, string, RoleKey, "active" | "suspended"][] = [
    ["กนกวรรณ ศรีสวัสดิ์", "kanokwan@example.com", "manager", "active"],
    ["ธีรพงษ์ ใจเย็น", "teerapong@example.com", "staff", "active"],
    ["พิมพ์ลดา รักษ์ดี", "pimlada@example.com", "viewer", "active"],
    ["สุรเชษฐ์ มั่นคง", "surachet@example.com", "staff", "suspended"],
  ];
  for (const [name, mail, role, status] of samples)
    await prisma.adminUser.upsert({
      where: { email: mail },
      update: {},
      create: { name, email: mail, role, status, permissions: ROLES[role].permissions },
    });
}

async function seedCompany() {
  // แถวตั้งค่าบริษัท (มีแถวเดียว)
  await prisma.companySetting.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1, hours: defaultHours() },
  });
}

async function seedProducts() {
  const cats = [
    ["โต๊ะ", "โต๊ะทำงานและโต๊ะอเนกประสงค์"],
    ["เก้าอี้", "เก้าอี้ทำงานและเก้าอี้พักผ่อน"],
    ["อุปกรณ์เสริม", "โคมไฟ ขาตั้ง และของจัดโต๊ะ"],
  ] as const;
  const catId: Record<string, string> = {};
  for (const [name, description] of cats) {
    const c = await prisma.category.upsert({ where: { name }, update: {}, create: { name, description } });
    catId[name] = c.id;
  }

  const products = [
    { sku: "DESK-120", name: "โต๊ะทำงานไม้โอ๊ค 120 ซม.", price: 2490, stock: 18, cat: "โต๊ะ", description: "ท็อปไม้โอ๊คแท้ ขาเหล็กพ่นสีดำ รับน้ำหนัก 80 กก." },
    { sku: "DESK-STAND", name: "โต๊ะปรับระดับไฟฟ้า", price: 12900, stock: 3, cat: "โต๊ะ" },
    { sku: "CHAIR-ERGO", name: "เก้าอี้ทำงาน Ergo", price: 4990, stock: 7, cat: "เก้าอี้", lowStockAt: 8 },
    { sku: "CHAIR-MESH", name: "เก้าอี้ตาข่ายพนักพิงสูง", price: 3290, stock: 0, cat: "เก้าอี้" },
    { sku: "LAMP-LED", name: "โคมไฟตั้งโต๊ะ LED", price: 890, stock: 42, cat: "อุปกรณ์เสริม" },
    { sku: "STAND-ALU", name: "ที่วางโน้ตบุ๊กอลูมิเนียม", price: 1290, stock: 25, cat: "อุปกรณ์เสริม" },
    { sku: "MAT-FELT", name: "แผ่นรองโต๊ะสักหลาด", price: 450, stock: 4, cat: "อุปกรณ์เสริม" },
    { sku: "FOOT-REST", name: "ที่พักเท้าปรับระดับ", price: 610, stock: 15, cat: "อุปกรณ์เสริม" },
    { sku: "SHELF-4", name: "ชั้นวางของเหล็ก 4 ชั้น", price: 1590, stock: 9, cat: null },
    { sku: "CABLE-TRAY", name: "รางเก็บสายไฟใต้โต๊ะ", price: 390, stock: 60, cat: null, isActive: false },
  ];
  for (const { cat, ...p } of products)
    await prisma.product.upsert({
      where: { sku: p.sku },
      update: {},
      create: { ...p, categoryId: cat ? catId[cat] : null },
    });
}

async function seedServices() {
  const groups = [
    ["ติดตั้งและประกอบ", "ประกอบเฟอร์นิเจอร์และติดตั้งถึงที่"],
    ["จัดส่ง", "บริการขนส่งและยกขึ้นอาคาร"],
    ["ซ่อมและดูแล", "ซ่อมแซม ทำความสะอาด และตรวจเช็กประจำปี"],
  ] as const;
  const gid: Record<string, string> = {};
  for (const [name, description] of groups) {
    const g = await prisma.serviceGroup.upsert({ where: { name }, update: {}, create: { name, description } });
    gid[name] = g.id;
  }

  const services = [
    { code: "SV-ASM-DESK", name: "ประกอบโต๊ะทำงาน", price: 490, durationMin: 60, g: "ติดตั้งและประกอบ", description: "ช่างประกอบถึงบ้าน รวมเก็บกล่องและขยะบรรจุภัณฑ์" },
    { code: "SV-ASM-CHAIR", name: "ประกอบเก้าอี้", price: 190, durationMin: 30, g: "ติดตั้งและประกอบ" },
    { code: "SV-WALL", name: "ติดตั้งชั้นวางติดผนัง", price: 690, durationMin: 90, g: "ติดตั้งและประกอบ" },
    { code: "SV-DLV-BKK", name: "จัดส่งกรุงเทพฯ และปริมณฑล", price: 350, durationMin: 0, g: "จัดส่ง" },
    { code: "SV-DLV-UP", name: "ยกขึ้นชั้นสูง (ไม่มีลิฟต์)", price: 150, durationMin: 0, g: "จัดส่ง", description: "คิดต่อชั้น ตั้งแต่ชั้น 2 ขึ้นไป" },
    { code: "SV-FIX", name: "ซ่อมเก้าอี้ทำงาน", price: 590, durationMin: 120, g: "ซ่อมและดูแล" },
    { code: "SV-CLEAN", name: "ทำความสะอาดเบาะผ้า", price: 890, durationMin: 180, g: "ซ่อมและดูแล", isActive: false },
  ];
  for (const { g, ...s } of services)
    await prisma.service.upsert({ where: { code: s.code }, update: {}, create: { ...s, groupId: gid[g] } });
}

async function seedContents() {
  const cats = [
    ["ข่าวสารและโปรโมชัน", "ประกาศ โปรโมชัน และกิจกรรมของร้าน"],
    ["บทความ", "เคล็ดลับจัดโต๊ะทำงานและการดูแลเฟอร์นิเจอร์"],
    ["คำถามที่พบบ่อย", "ตอบคำถามเรื่องการสั่งซื้อ จัดส่ง และรับประกัน"],
  ] as const;
  const cid: Record<string, string> = {};
  for (const [name, description] of cats) {
    const c = await prisma.contentCategory.upsert({ where: { name }, update: {}, create: { name, description } });
    cid[name] = c.id;
  }

  const contents = [
    {
      slug: "year-end-sale-2026",
      title: "ลดส่งท้ายปี สูงสุด 30% ทั้งร้าน",
      excerpt: "โต๊ะ เก้าอี้ และอุปกรณ์เสริมลดราคา ถึง 31 ธันวาคมนี้",
      body: "ฉลองส่งท้ายปีด้วยส่วนลดสูงสุด 30% สำหรับสินค้าทุกหมวด\n\nเงื่อนไข: เฉพาะคำสั่งซื้อออนไลน์ ตั้งแต่วันนี้ถึง 31 ธ.ค.",
      status: "published" as const,
      c: "ข่าวสารและโปรโมชัน",
    },
    {
      slug: "ergonomic-desk-setup",
      title: "จัดโต๊ะทำงานให้ถูกหลักสรีระใน 5 ขั้นตอน",
      excerpt: "ปรับความสูงเก้าอี้ จอ และคีย์บอร์ด ลดอาการปวดหลังและคอ",
      body: "1. ปรับเก้าอี้ให้เท้าวางราบกับพื้น\n2. จอภาพอยู่ระดับสายตา ห่างประมาณหนึ่งช่วงแขน\n3. ข้อศอกทำมุม 90 องศา\n4. พักสายตาทุก 20 นาที\n5. ลุกเดินทุกชั่วโมง",
      status: "published" as const,
      c: "บทความ",
    },
    {
      slug: "delivery-faq",
      title: "สั่งซื้อแล้วจัดส่งกี่วัน?",
      excerpt: "",
      body: "กรุงเทพฯ และปริมณฑล 1–2 วันทำการ ต่างจังหวัด 2–4 วันทำการ",
      status: "draft" as const,
      c: "คำถามที่พบบ่อย",
    },
  ];
  for (const { c, ...x } of contents)
    await prisma.content.upsert({
      where: { slug: x.slug },
      update: {},
      create: { ...x, categoryId: cid[c], publishedAt: x.status === "published" ? new Date() : null },
    });
}

async function seedOrders() {
  // สร้างคำสั่งซื้อตัวอย่างเฉพาะตอนที่ยังไม่มีคำสั่งซื้อเลย
  if ((await prisma.order.count()) > 0) return;

  type Row = [string, string, string, [string, number, number][], number, OrderStatus, PaymentMethod, number];
  const rows: Row[] = [
    ["สมชาย ใจดี", "081-234-5678", "12/4 ถ.สุขุมวิท แขวงคลองเตย กรุงเทพฯ 10110", [["โต๊ะทำงานไม้โอ๊ค 120 ซม.", 2490, 1]], 0, "pending", "bank_transfer", 10],
    ["บริษัท ภูผา จำกัด", "02-555-0142", "88 อาคารภูผาทาวเวอร์ ถ.พระราม 9 กรุงเทพฯ 10310", [["เก้าอี้ทำงาน Ergo", 4990, 3], ["โคมไฟตั้งโต๊ะ LED", 890, 3]], 0, "shipping", "bank_transfer", 42],
    ["วริศรา แก้วมณี", "089-765-4321", "55 หมู่ 3 ต.สุเทพ อ.เมือง เชียงใหม่ 50200", [["ที่วางโน้ตบุ๊กอลูมิเนียม", 1290, 1]], 60, "done", "promptpay", 65],
    ["ธนกฤต พงษ์ไทย", "086-111-2233", "9/9 ถ.มิตรภาพ ต.ในเมือง อ.เมือง ขอนแก่น 40000", [["เก้าอี้ทำงาน Ergo", 4990, 1], ["ที่พักเท้าปรับระดับ", 610, 1]], 0, "pending", "bank_transfer", 130],
    ["ปิยะนุช ศรีสุข", "082-909-1010", "101 ซ.ลาดพร้าว 71 กรุงเทพฯ 10230", [["โคมไฟตั้งโต๊ะ LED", 890, 1]], 50, "cancelled", "credit_card", 190],
    ["ศุภชัย ทองดี", "087-400-7788", "27 ถ.นิมมานเหมินท์ ต.สุเทพ เชียงใหม่ 50200", [["ชั้นวางของเหล็ก 4 ชั้น", 1590, 2]], 120, "paid", "credit_card", 260],
    ["อรทัย สายบุญ", "084-556-7001", "63 ถ.เพชรเกษม อ.หาดใหญ่ สงขลา 90110", [["โต๊ะทำงานไม้โอ๊ค 120 ซม.", 2490, 1], ["ที่วางโน้ตบุ๊กอลูมิเนียม", 1290, 1]], 90, "paid", "promptpay", 340],
    ["ร้านกาแฟต้นรัก", "038-777-210", "5 ถ.ชายหาด ต.แสนสุข ชลบุรี 20130", [["ชั้นวางของเหล็ก 4 ชั้น", 1590, 4]], 150, "shipping", "bank_transfer", 520],
    ["นภัสสร จันทร์เพ็ญ", "081-300-4455", "14 ซ.รามอินทรา 40 กรุงเทพฯ 10230", [["ที่พักเท้าปรับระดับ", 610, 2]], 50, "done", "promptpay", 780],
    ["กิตติพงษ์ วัฒนา", "085-212-9090", "71 ถ.ศรีนครินทร์ อ.เมือง สมุทรปราการ 10270", [["เก้าอี้ทำงาน Ergo", 4990, 1]], 100, "paid", "credit_card", 1010],
    ["มาลี ใจงาม", "089-090-3030", "22 หมู่ 5 ต.หนองหอย เชียงใหม่ 50000", [["โคมไฟตั้งโต๊ะ LED", 890, 2]], 60, "shipping", "cod", 1400],
    ["ชัยวัฒน์ รุ่งเรือง", "083-818-1212", "3 ถ.สีลม แขวงสุริยวงศ์ กรุงเทพฯ 10500", [["โต๊ะทำงานไม้โอ๊ค 120 ซม.", 2490, 2]], 0, "done", "bank_transfer", 2300],
    ["สุดารัตน์ บุญมา", "086-707-6060", "48 ถ.มหาจักรพรรดิ์ อ.เมือง นครราชสีมา 30000", [["ที่วางโน้ตบุ๊กอลูมิเนียม", 1290, 1]], 50, "done", "promptpay", 3100],
    ["อดิศักดิ์ เพชรรัตน์", "082-123-4567", "17 ถ.รัชดาภิเษก กรุงเทพฯ 10400", [["ชั้นวางของเหล็ก 4 ชั้น", 1590, 1]], 50, "done", "credit_card", 4200],
  ];
  const carriers = ["Kerry Express", "Flash Express", "ไปรษณีย์ไทย", "J&T Express"];
  const flow: OrderStatus[] = ["pending", "paid", "shipping", "done"];
  const productId = Object.fromEntries(
    (await prisma.product.findMany({ select: { id: true, name: true } })).map((p) => [p.name, p.id])
  );
  const now = Date.now();

  // เก่าสุดก่อน เพื่อให้เลขคำสั่งซื้อเรียงตามเวลา
  for (const [n, [name, phone, address, items, fee, status, payment, minAgo]] of [...rows].reverse().entries()) {
    const created = new Date(now - minAgo * 60_000);
    const path = status === "cancelled" ? (["pending", "cancelled"] as OrderStatus[]) : flow.slice(0, flow.indexOf(status) + 1);
    const shipped = status === "shipping" || status === "done";
    const customer = await prisma.customer.create({ data: { name, phone, address, createdAt: created } });
    await prisma.order.create({
      data: {
        customerId: customer.id,
        customerName: name,
        customerPhone: phone,
        shipAddress: address,
        status,
        paymentMethod: payment,
        shippingFee: fee,
        carrier: shipped ? carriers[n % carriers.length] : null,
        trackingNo: shipped ? "TH" + String((n + 1) * 98765431).padStart(10, "0") : null,
        createdAt: created,
        items: { create: items.map(([iname, price, qty]) => ({ name: iname, price, qty, productId: productId[iname] ?? null })) },
        history: {
          create: path.map((s, i) => ({
            status: s,
            createdAt: new Date(created.getTime() + Math.round(((now - created.getTime()) * i) / path.length)),
          })),
        },
      },
    });
  }
}

async function main() {
  await seedUsers();
  await seedCompany();
  await seedProducts();
  await seedServices();
  await seedContents();
  await seedOrders();
  console.log("seed เสร็จแล้ว");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
