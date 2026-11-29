# Absolute

เว็บแอปพร้อมระบบหลังบ้าน (admin) สำหรับจัดการคำสั่งซื้อ สินค้า บริการ เนื้อหา ผู้ใช้ และการตั้งค่าบริษัท สร้างด้วย Next.js + Prisma + PostgreSQL ข้อมูลทุกหน้าเก็บในฐานข้อมูลผ่าน Prisma

![Tech stack](docs/tech-stack.svg)

## Tech stack

| ชั้น | เทคโนโลยี |
| --- | --- |
| Frontend / Backend | [Next.js](https://nextjs.org) 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 4 |
| ORM | [Prisma](https://www.prisma.io) 7 + `@prisma/adapter-pg` |
| Database | PostgreSQL |
| Auth | bcryptjs (แฮชรหัสผ่าน) + session token สุ่ม เก็บเฉพาะแฮชในตาราง `admin_sessions` |

## เริ่มต้นใช้งาน

### 1. สิ่งที่ต้องมี

- Node.js 20 ขึ้นไป
- PostgreSQL (ติดตั้งในเครื่อง, Docker หรือบริการคลาวด์ก็ได้)

### 2. ติดตั้ง dependencies

```bash
npm install
```

### 3. ตั้งค่า environment

โปรเจกต์ใช้ไฟล์ env แยกตามสภาพแวดล้อม (ทั้งสองไฟล์ถูก ignore ใน git แล้ว):

| ไฟล์ | ใช้กับ |
| --- | --- |
| `.env.dev` | พัฒนาบนเครื่อง: `npm run dev`, `db:migrate`, `db:seed`, `db:studio` |
| `.env.prod` | เซิร์ฟเวอร์จริง: `build:prod`, `start:prod`, `db:deploy:prod`, `db:seed:prod` |

ทั้งสองไฟล์มีตัวแปรชุดเดียวกัน:

```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DATABASE"
ADMIN_EMAIL="admin@example.com"   # บัญชีเจ้าของระบบคนแรก (สร้างตอน seed)
ADMIN_PASSWORD="อย่างน้อย 8 ตัว"
```

ค่าเริ่มต้นในแต่ละไฟล์:

- **`.env.dev`** ใช้ได้ทันที: ฐานข้อมูล `absolute_dev` บน `localhost:5432` (ผู้ใช้ `postgres` / รหัส `postgres`), แอดมิน `admin@example.com` / `dev-admin-1234` ถ้า PostgreSQL บนเครื่องใช้ชื่อผู้ใช้หรือรหัสผ่านอื่น ให้แก้ `DATABASE_URL`
- **`.env.prod`** ต้องแก้ก่อนใช้: เปลี่ยน `DATABASE_URL` เป็นของฐานข้อมูลจริง (คง `sslmode=require` ไว้) และ `ADMIN_EMAIL` เป็นอีเมลจริง ส่วน `ADMIN_PASSWORD` สุ่มไว้ให้แล้ว เก็บไว้ในที่ปลอดภัย

> - `npm run dev` ต้องมีไฟล์ `.env.dev` (ไม่มีจะขึ้น error ทันที) คนที่ clone โปรเจกต์ใหม่ต้องสร้างไฟล์นี้เองตามตัวอย่างด้านบน
> - ห้าม commit หรือส่ง `.env.prod` ต่อในแชต/อีเมล
> - ถ้า deploy บน Vercel, Railway, Render ฯลฯ ให้ใส่ค่าในหน้า Environment Variables ของผู้ให้บริการ แล้วใช้ `npm run build` / `npm run start` ตามปกติ

### 4. เตรียมฐานข้อมูล

```bash
createdb absolute_dev               # สร้างฐานข้อมูลบนเครื่อง (ครั้งแรกครั้งเดียว)
npm run db:migrate -- --name init   # สร้างตารางทั้งหมด
npm run db:seed                     # generate Prisma Client + แอดมินคนแรก + ข้อมูลตัวอย่างทุกเมนู (รันซ้ำได้ ไม่สร้างซ้ำ)
```

ขึ้นเซิร์ฟเวอร์จริง:

```bash
npm run db:deploy:prod   # ใช้ migration ที่มีอยู่กับฐานข้อมูล production (ไม่สร้าง migration ใหม่)
npm run db:seed:prod     # ครั้งแรกเท่านั้น: สร้างบัญชีเจ้าของระบบ
npm run build:prod && npm run start:prod
```

### 5. รัน dev server

```bash
npm run dev
```

- หน้าเว็บ: http://localhost:3000
- หลังบ้าน: http://localhost:3000/ab-admin (ยังไม่ล็อกอินจะถูกส่งไป `/admin-login`)
- เข้าสู่ระบบด้วย `ADMIN_EMAIL` / `ADMIN_PASSWORD` ที่ตั้งไว้ใน `.env.dev`
- ผู้ใช้ตัวอย่างคนอื่นยังไม่มีรหัสผ่าน ตั้งให้ได้ที่เมนู "ผู้ใช้งาน"

## เมนูหลังบ้าน

| เมนู | หน้า |
| --- | --- |
| ภาพรวม | `/ab-admin` ยอดขาย 7 วัน งานที่ต้องทำ คำสั่งซื้อล่าสุด |
| คำสั่งซื้อ | `/ab-admin/orders` ยืนยันชำระเงิน จัดส่ง ยกเลิก |
| สินค้า | `/ab-admin/products` รายการสินค้า · `/ab-admin/products/categories` จัดกลุ่มสินค้า |
| บริการ | `/ab-admin/services` รายการบริการ · `/ab-admin/services/groups` กลุ่มการให้บริการ |
| เนื้อหา | `/ab-admin/contents` รายการเนื้อหา · `/ab-admin/contents/categories` จัดกลุ่มเนื้อหา |
| ผู้ใช้งาน | `/ab-admin/users` ผู้ดูแล สิทธิ์รายเมนู และรหัสผ่าน |
| ตั้งค่าบริษัท | `/ab-admin/settings/company` ข้อมูลบริษัท ช่องทางติดต่อ แผนที่ เวลาทำการ |

## คำสั่งที่ใช้บ่อย

| คำสั่ง | ทำอะไร |
| --- | --- |
| `npm run dev` | รัน development server (อ่าน `.env.dev`) |
| `npm run build` / `npm run build:prod` | build สำหรับ production (`:prod` อ่าน `.env.prod`) |
| `npm run start` / `npm run start:prod` | รัน production server (ต้อง build ก่อน) |
| `npm run lint` | ตรวจโค้ดด้วย ESLint |
| `npm run db:studio` | เปิด GUI ดู/แก้ข้อมูลในฐานข้อมูล dev |
| `npm run db:migrate -- --name <ชื่อ>` | สร้าง migration ใหม่หลังแก้ schema |
| `npm run db:seed` | ใส่ข้อมูลเริ่มต้น/ตัวอย่าง |
| `npm run db:generate` | สร้าง Prisma Client ใหม่ (หลังแก้ `schema.prisma`) |

## โครงสร้างโปรเจกต์

```
app/
  page.tsx              หน้าแรก
  admin-login/          หน้าเข้าสู่ระบบหลังบ้าน
  ab-admin/             หน้าหลังบ้าน (overview, orders, products, services, contents, users, settings)
  api/admin/            API ทั้งหมด (อ่าน/เขียนฐานข้อมูลผ่าน Prisma)
components/admin/       คอมโพเนนต์หลังบ้าน (Sidebar, Login, *Manager, GroupManager)
lib/
  prisma.ts             Prisma Client (instance เดียวทั้งแอป)
  admin-auth.ts         session ของแอดมิน (สร้าง/ตรวจ token)
  permissions.ts        บทบาทและสิทธิ์รายเมนู
  products.ts, services.ts, contents.ts, orders.ts, business-hours.ts
                        ชนิดข้อมูล + ตรวจข้อมูล (ใช้ร่วมกันทั้งหน้าเว็บและ API)
  repo/                 แปลงข้อมูลจากฐานข้อมูลเป็นรูปแบบที่หน้าเว็บใช้
proxy.ts                กันหน้า /ab-admin ถ้ายังไม่ล็อกอิน
prisma/
  schema.prisma         โครงสร้างฐานข้อมูล
  seed.ts               ข้อมูลเริ่มต้นและข้อมูลตัวอย่าง
prisma.config.ts        ตั้งค่า Prisma (อ่าน DATABASE_URL จาก .env)
docs/tech-stack.svg     แผนภาพ tech stack
```

## Data model

| กลุ่ม | Models |
| --- | --- |
| ผู้ดูแลระบบ | `AdminUser`, `AdminSession` (enum `Role`, `UserStatus`) |
| ตั้งค่า | `CompanySetting` (มีแถวเดียว) |
| สินค้า | `Product`, `Category` |
| บริการ | `Service`, `ServiceGroup` |
| เนื้อหา | `Content`, `ContentCategory` (enum `ContentStatus`) |
| ลูกค้า | `Customer` |
| คำสั่งซื้อ | `Order`, `OrderItem`, `OrderStatusHistory` (enum `OrderStatus`, `PaymentMethod`) |

ดูรายละเอียดฟิลด์ทั้งหมดได้ที่ `prisma/schema.prisma`

## หมายเหตุสำหรับนักพัฒนา

- โปรเจกต์นี้ใช้ Next.js 16 ซึ่ง API บางส่วนเปลี่ยนจากเวอร์ชันก่อน ดูคู่มือได้ที่ `node_modules/next/dist/docs/` (รายละเอียดใน `AGENTS.md`)
- Prisma 7 ไม่ใส่ `url` ใน `schema.prisma` แล้ว ให้ตั้งผ่าน `prisma.config.ts` แทน
- Prisma Client ถูก generate ไปที่ `generated/prisma` (ไม่อยู่ใน git) และ import ผ่าน `@/generated/prisma/client`
- Prisma 7 ไม่ generate client ให้อัตโนมัติหลัง `migrate dev` แล้ว แต่ `npm install`, `npm run build` และ `npm run db:seed` สั่ง `prisma generate` ให้เอง หลังแก้ schema ให้รัน `npm run db:generate`
