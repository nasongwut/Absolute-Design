# Absolute

เว็บแอปพร้อมระบบหลังบ้าน (admin) สำหรับจัดการคำสั่งซื้อ ผู้ใช้ และการตั้งค่าบริษัท สร้างด้วย Next.js + Prisma + PostgreSQL

![Tech stack](docs/tech-stack.svg)

## Tech stack

| ชั้น | เทคโนโลยี |
| --- | --- |
| Frontend / Backend | [Next.js](https://nextjs.org) 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 4 |
| ORM | [Prisma](https://www.prisma.io) 7 + `@prisma/adapter-pg` |
| Database | PostgreSQL |
| Auth | bcryptjs (แฮชรหัสผ่าน) + session token เก็บแบบแฮชในฐานข้อมูล |

## เริ่มต้นใช้งาน

### 1. สิ่งที่ต้องมี

- Node.js 20 ขึ้นไป
- PostgreSQL (ติดตั้งในเครื่อง, Docker หรือบริการคลาวด์ก็ได้)

### 2. ติดตั้ง dependencies

```bash
npm install
```

### 3. ตั้งค่า environment

สร้างไฟล์ `.env` ที่ root ของโปรเจกต์:

```env
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/absolute"

# ใช้ตอนรัน seed เพื่อสร้างบัญชีเจ้าของระบบคนแรก
ADMIN_EMAIL="admin@example.com"
ADMIN_PASSWORD="ตั้งรหัสผ่านที่นี่"
```

> ไฟล์ `.env*` ถูก ignore ไว้ใน `.gitignore` แล้ว อย่า commit รหัสผ่านจริงขึ้น git

### 4. เตรียมฐานข้อมูล

```bash
npx prisma migrate dev   # สร้างตารางตาม prisma/schema.prisma
npx prisma generate      # สร้าง Prisma Client ไปที่ generated/prisma
npx prisma db seed       # สร้างแอดมินคนแรก, ตั้งค่าบริษัท และสินค้าตัวอย่าง
```

### 5. รัน dev server

```bash
npm run dev
```

- หน้าเว็บ: http://localhost:3000
- หลังบ้าน: http://localhost:3000/ab-admin

## คำสั่งที่ใช้บ่อย

| คำสั่ง | ทำอะไร |
| --- | --- |
| `npm run dev` | รัน development server |
| `npm run build` | build สำหรับ production |
| `npm run start` | รัน production server (ต้อง build ก่อน) |
| `npm run lint` | ตรวจโค้ดด้วย ESLint |
| `npx prisma studio` | เปิด GUI ดู/แก้ข้อมูลในฐานข้อมูล |
| `npx prisma migrate dev --name <ชื่อ>` | สร้าง migration ใหม่หลังแก้ schema |

## โครงสร้างโปรเจกต์

```
app/
  page.tsx              หน้าแรก
  ab-admin/             หน้าหลังบ้าน (overview, orders, users, settings)
  api/admin/            API: login, logout, orders, users, company
components/admin/       คอมโพเนนต์หลังบ้าน (Login, Sidebar)
lib/
  prisma.ts             Prisma Client (instance เดียวทั้งแอป)
  permissions.ts        บทบาทและสิทธิ์ (owner / manager / staff / viewer / custom)
  admin-auth.ts         ตรวจสอบ session ของแอดมิน
  orders*.ts, users-store.ts   logic จัดการข้อมูล
prisma/
  schema.prisma         โครงสร้างฐานข้อมูล
  seed.ts               ข้อมูลเริ่มต้น
prisma.config.ts        ตั้งค่า Prisma (อ่าน DATABASE_URL จาก .env)
docs/tech-stack.svg     แผนภาพ tech stack
```

## Data model

| กลุ่ม | Models |
| --- | --- |
| ผู้ดูแลระบบ | `AdminUser`, `AdminSession` (enum `Role`, `UserStatus`) |
| ตั้งค่า | `CompanySetting` (มีแถวเดียว) |
| สินค้าและลูกค้า | `Product`, `Customer` |
| คำสั่งซื้อ | `Order`, `OrderItem`, `OrderStatusHistory` (enum `OrderStatus`, `PaymentMethod`) |

ดูรายละเอียดฟิลด์ทั้งหมดได้ที่ `prisma/schema.prisma`

## หมายเหตุสำหรับนักพัฒนา

- โปรเจกต์นี้ใช้ Next.js 16 ซึ่ง API บางส่วนเปลี่ยนจากเวอร์ชันก่อน ดูคู่มือได้ที่ `node_modules/next/dist/docs/` (รายละเอียดใน `AGENTS.md`)
- Prisma 7 ไม่ใส่ `url` ใน `schema.prisma` แล้ว ให้ตั้งผ่าน `prisma.config.ts` แทน
- Prisma Client ถูก generate ไปที่ `generated/prisma` และ import ผ่าน `@/generated/prisma/client`
