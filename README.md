# Absolute

เว็บไซต์บริษัท 2 ภาษา (ไทย/อังกฤษ) พร้อมระบบหลังบ้าน (admin) สำหรับจัดการเนื้อหาหน้าเว็บ สินค้า ผลงาน ข้อความติดต่อ คำสั่งซื้อ บริการ ผู้ใช้ และการตั้งค่าบริษัท สร้างด้วย Next.js + Prisma + PostgreSQL ข้อมูลทุกหน้าเก็บในฐานข้อมูลผ่าน Prisma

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

**ติดตั้งอัตโนมัติ (แนะนำ)** — ติดตั้ง Git, Node.js 24 (ตาม `.nvmrc`), PostgreSQL 18, สร้างฐานข้อมูล `absolute_dev`,
สร้าง `.env.dev`, `npm ci`, migrate และ seed ให้ในคำสั่งเดียว (รันซ้ำได้)

```bash
bash scripts/install_dev.sh                                        # macOS (หรือ Git Bash บน Windows)
powershell -ExecutionPolicy Bypass -File scripts\install_dev.ps1   # Windows PowerShell
```

เพิ่ม `--with-apps` / `-WithApps` เพื่อติดตั้ง VS Code และ pgAdmin 4 ด้วย ถ้าใช้สคริปต์นี้แล้วข้ามไปขั้นที่ 5 ได้เลย
รายละเอียดอยู่ใน `scripts/README.md`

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

หรือรวมเป็นคำสั่งเดียว (อัปเดตฐานข้อมูล → build → เปิดเซิร์ฟเวอร์):

```bash
npm run production
```

### 5. รัน dev server

```bash
npm run dev
```

- หน้าเว็บ: http://localhost:3000 (เปลี่ยนไป `/th` หรือ `/en` ตามภาษาเบราว์เซอร์)
- หลังบ้าน: http://localhost:3000/ab-admin (ยังไม่ล็อกอินจะถูกส่งไป `/admin-login`)
- เข้าสู่ระบบด้วย `ADMIN_EMAIL` / `ADMIN_PASSWORD` ที่ตั้งไว้ใน `.env.dev`
- ผู้ใช้ตัวอย่างคนอื่นยังไม่มีรหัสผ่าน ตั้งให้ได้ที่เมนู "ผู้ใช้งาน"

## หน้าเว็บไซต์

ทุกหน้ามี 2 ภาษา: `/th/...` และ `/en/...` (หน้าตาตามต้นแบบ `website-review-v147`)

| หน้า | path | ข้อความแก้ที่ | ข้อมูลรายการแก้ที่ |
| --- | --- | --- | --- |
| หน้าแรก | `/th` | เว็บไซต์ > หน้าแรก | |
| เกี่ยวกับเรา | `/th/about` | เว็บไซต์ > เกี่ยวกับเรา | |
| บริการ | `/th/services` | เว็บไซต์ > บริการ | |
| สินค้า | `/th/products` | เว็บไซต์ > สินค้า (หน้า) | สินค้า > รายการสินค้า (เฉพาะที่ "เปิดขาย") |
| ผลงาน | `/th/portfolio`, `/th/portfolio/<slug>` | เว็บไซต์ > ผลงาน (หน้า) | เว็บไซต์ > รายการผลงาน |
| ติดต่อเรา | `/th/contact` | เว็บไซต์ > ติดต่อเรา | ชื่อ/ที่อยู่/เบอร์/อีเมล/LINE จาก ตั้งค่าบริษัท |
| ส่วนหัว/ส่วนท้าย | ทุกหน้า | เว็บไซต์ > ส่วนหัวและส่วนท้าย | |

- ข้อความทุกช่องมีช่องไทยและอังกฤษ ช่องอังกฤษที่เว้นว่างจะแสดงภาษาไทยแทน
- ช่องในหน้าแก้ไขสร้างจาก `lib/cms/pages.ts` อัตโนมัติ (เพิ่ม/ลดช่องได้ที่ไฟล์นี้)
- รูปที่อัปโหลดจากหลังบ้านเก็บในฐานข้อมูล (ตาราง `media`) เปิดที่ `/media/<id>`
- บันทึกในหลังบ้านแล้วหน้าเว็บเปลี่ยนทันที (cache ถูกล้างด้วย `revalidateTag`)
- แบบฟอร์มหน้าติดต่อเราส่งไปที่ `/api/contact` เก็บข้อความและไฟล์แนบ (รูป/วิดีโอ ไม่เกิน 15 MB รวม) ในฐานข้อมูล
  ถ้า deploy บน Vercel คำขอหนึ่งครั้งรับได้ไม่เกิน 4.5 MB ไฟล์แนบที่ใหญ่กว่านั้นจะส่งไม่ผ่าน

## เมนูหลังบ้าน

| เมนู | หน้า |
| --- | --- |
| ภาพรวม | `/ab-admin` ยอดขาย 7 วัน งานที่ต้องทำ คำสั่งซื้อล่าสุด ข้อความติดต่อตามขั้นตอนงาน |
| คำสั่งซื้อ | `/ab-admin/orders` ยืนยันชำระเงิน จัดส่ง ยกเลิก |
| สินค้า | `/ab-admin/products` รายการสินค้า (รวมข้อมูลหน้าเว็บ: แบรนด์ สภาพ ประกัน รูปเพิ่มเติม) · `/ab-admin/products/categories` จัดกลุ่มสินค้า (= หมวดหมู่บนเว็บ) |
| บริการ | `/ab-admin/services` รายการบริการ · `/ab-admin/services/groups` กลุ่มการให้บริการ |
| เนื้อหา | `/ab-admin/contents` รายการเนื้อหา · `/ab-admin/contents/categories` จัดกลุ่มเนื้อหา |
| เว็บไซต์ | `/ab-admin/website/<หน้า>` แก้ข้อความ/รูปของแต่ละหน้า · `/ab-admin/website/works` รายการผลงาน |
| ข้อความติดต่อ | `/ab-admin/enquiries` ข้อความจากหน้าติดต่อเรา ไฟล์แนบ ขั้นตอนงาน บันทึกภายใน และประวัติ |
| ผู้ใช้งาน | `/ab-admin/users` ผู้ดูแล สิทธิ์รายเมนู และรหัสผ่าน |
| ตั้งค่าบริษัท | `/ab-admin/settings/company` ข้อมูลบริษัท ช่องทางติดต่อ แผนที่ เวลาทำการ |

### ขั้นตอนงานของข้อความติดต่อ

ใหม่ → กำลังพิจารณา (เปิดอ่านครั้งแรกเปลี่ยนให้อัตโนมัติ) → ติดต่อลูกค้าแล้ว → เสนอราคาแล้ว → กำลังดำเนินงาน → เสร็จสิ้น หรือ ยกเลิก
ทุกการเปลี่ยนขั้นตอนหรือเพิ่มความเห็นจะบันทึกในประวัติ (ตาราง `enquiry_events`) พร้อมเวลาและชื่อผู้ดูแล

## คำสั่งที่ใช้บ่อย

| คำสั่ง | ทำอะไร |
| --- | --- |
| `npm run dev` | รัน development server (อ่าน `.env.dev`) |
| `npm run build` / `npm run build:prod` | build สำหรับ production (`:prod` อ่าน `.env.prod`) |
| `npm run start` / `npm run start:prod` | รัน production server (ต้อง build ก่อน) |
| `npm run production` | `db:deploy:prod` + `build:prod` + `start:prod` ในคำสั่งเดียว (ใช้ `.env.prod`) |
| `npm run lint` | ตรวจโค้ดด้วย ESLint |
| `npm run docs:help` | สร้างหน้าคู่มือการใช้งานแบบแยก `docs/user-guide.html` ใหม่ (หลังแก้ `lib/help.ts`) |
| `npm run db:studio` | เปิด GUI ดู/แก้ข้อมูลในฐานข้อมูล dev |
| `npm run db:migrate -- --name <ชื่อ>` | สร้าง migration ใหม่หลังแก้ schema |
| `npm run db:seed` | ใส่ข้อมูลเริ่มต้น/ตัวอย่าง |
| `npm run db:generate` | สร้าง Prisma Client ใหม่ (หลังแก้ `schema.prisma`) |

## โครงสร้างโปรเจกต์

```
app/
  (site)/[lang]/        หน้าเว็บไซต์ 2 ภาษา (หน้าแรก about services products portfolio contact) + site.css จากต้นแบบ
  (admin)/admin-login/  หน้าเข้าสู่ระบบหลังบ้าน
  (admin)/ab-admin/     หน้าหลังบ้าน (overview, orders, products, services, contents, website, enquiries, users, settings)
  api/admin/            API หลังบ้าน (อ่าน/เขียนฐานข้อมูลผ่าน Prisma)
  api/public/           API สาธารณะ (ดู docs/public-api.md)
  api/contact/          รับแบบฟอร์มติดต่อเรา
  media/                ส่งรูปที่อัปโหลดจากหลังบ้าน
components/admin/       คอมโพเนนต์หลังบ้าน (Sidebar, Login, *Manager, PageEditor)
components/site/        คอมโพเนนต์หน้าเว็บ (ส่วนหัว ส่วนท้าย แกลเลอรี ตัวกรองสินค้า แบบฟอร์ม)
lib/
  cms/                  ช่องข้อความของแต่ละหน้าเว็บ (pages.ts) + อ่าน/ตรวจข้อมูล
  site/                 ดึงข้อมูลสำหรับหน้าเว็บ (มี cache)
  enquiries.ts, works.ts  ชนิดข้อมูลข้อความติดต่อ/ผลงาน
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
public/site/            รูปและโลโก้จากต้นแบบเว็บไซต์
```

## Data model

| กลุ่ม | Models |
| --- | --- |
| ผู้ดูแลระบบ | `AdminUser`, `AdminSession` (enum `Role`, `UserStatus`) |
| ตั้งค่า | `CompanySetting` (มีแถวเดียว) |
| สินค้า | `Product`, `Category` (enum `ProductCondition`, `ProductAvailability`) |
| บริการ | `Service`, `ServiceGroup` |
| เนื้อหา | `Content`, `ContentCategory` (enum `ContentStatus`) |
| ลูกค้า | `Customer` |
| คำสั่งซื้อ | `Order`, `OrderItem`, `OrderStatusHistory` (enum `OrderStatus`, `PaymentMethod`) |
| เว็บไซต์ | `SitePage` (ข้อความแต่ละหน้า), `Media` (รูปที่อัปโหลด), `Work` (ผลงาน, enum `WorkCategory`) |
| ข้อความติดต่อ | `Enquiry`, `EnquiryFile`, `EnquiryEvent` (enum `EnquiryStatus`) |

ดูรายละเอียดฟิลด์ทั้งหมดได้ที่ `prisma/schema.prisma`

## Timeline การพัฒนา

เวลาเป็นเวลาประเทศไทย (UTC+7) อ้างอิงจากประวัติ git ดูรายละเอียดแต่ละรอบได้ด้วย `git show <commit>`

### 29 พ.ย. 2569 (2026)

| เวลา | commit | งาน |
| --- | --- | --- |
| 22:05 | `825da30` | เริ่มโปรเจกต์ด้วย Create Next App (Next.js 16) |
| 23:08 | `5beb040` | วางระบบหลังบ้านชุดแรก: หน้าเข้าสู่ระบบ ภาพรวม คำสั่งซื้อ สินค้า ผู้ใช้งานและสิทธิ์รายเมนู ตั้งค่าบริษัท พร้อม Prisma schema และ seed เริ่มต้น |
| 23:15 | `787ba25` | เขียน README ภาษาไทย และแผนภาพ tech stack (`docs/tech-stack.svg`) |
| 23:16 | `ee578ee` | ปรับ `package-lock.json` |

### 30 พ.ย. 2569 (2026)

| เวลา | commit | งาน |
| --- | --- | --- |
| 00:29 | `936f84b` | ไล่แก้ error ทุกหน้า · ทำเมนูสินค้า (รายการ + จัดกลุ่ม) บริการ (รายการ + กลุ่มการให้บริการ) เนื้อหา (รายการ + จัดกลุ่ม) · ย้ายข้อมูลทุกหน้าไปเก็บใน PostgreSQL ผ่าน Prisma · แยก `.env.dev` / `.env.prod` พร้อมคำสั่ง `db:*` |
| 11:43 | `848c0c2` | **เว็บไซต์ 2 ภาษา (TH/EN)** ตามต้นแบบ website-review-v147 ทั้งรอบ ได้แก่ |
| | | · หลังบ้านและ API สาธารณะรองรับ 2 ภาษา (`docs/public-api.md`) |
| | | · หน้าแรก ส่วนหัว และส่วนท้ายตามต้นแบบ |
| | | · ระบบแก้ข้อความ/รูปทุกหน้าจากหลังบ้าน (เมนู เว็บไซต์) และอัปโหลดรูปเก็บในฐานข้อมูล |
| | | · หน้าเกี่ยวกับเรา บริการ ผลงาน (พร้อมหน้ารายละเอียดผลงาน) ติดต่อเรา และสินค้า |
| | | · แบบฟอร์มติดต่อเรา + เมนูข้อความติดต่อ ติดตามขั้นตอนงาน (ใหม่ → … → เสร็จสิ้น) พร้อมประวัติและบันทึกภายใน |
| | | · ภาพรวมหลังบ้านแสดงข้อความติดต่อ · ข้อมูลสินค้าสำหรับหน้าเว็บ (แบรนด์ สภาพ ประกัน รูปเพิ่มเติม) |
| 12:44 | `3af36ba` | **slug และหน้ารายละเอียด** ของสินค้า บริการ บทความ และหมวด/กลุ่ม (`/products/<slug>`, `/services/<slug>`, `/news/<slug>` ฯลฯ) · แก้หน้าที่เพิ่มหลัง build แล้วได้ 404 · session หมดอายุพากลับหน้าเข้าสู่ระบบ · migrate ผ่าน Neon pooler แล้ว timeout · ย้ายข้อความติดต่อขึ้นบนสุดของหน้าภาพรวม · คำสั่ง `npm run production` |
| 12:46 | `3df3409` | เพิ่ม Timeline และประวัติ migration ใน README |
| 14:06 | `e55364b` | **หน้าบริการหลัก + SEO + หลังบ้านโฉมใหม่** ได้แก่ |
| | | · การ์ดบริการหลัก 4 ใบมีหน้าของตัวเอง `/services/<slug>` (แกลเลอรี ขอบเขตงาน รายละเอียด ปุ่มสอบถาม) แก้ได้ที่ เว็บไซต์ > บริการ |
| | | · `sitemap.xml` ทุกหน้าทั้ง 2 ภาษา (รวมทุก slug) และ `robots.txt` (กันหลังบ้านและ API) |
| | | · หลังบ้านใช้สีและฟอนต์เดียวกับเว็บไซต์ (teal #008080 + เหลือง #FFD866, Prompt) เมนูด้านข้างมีโลโก้ หน้าเข้าสู่ระบบและหน้าภาพรวมออกแบบใหม่ |
| 14:10 | | อัปเดต Timeline |
| 15:06 | `e9aaa96` | คู่มือการใช้งานสำหรับผู้ดูแล: เมนูคู่มือในหลังบ้าน + หน้าแยก `docs/user-guide.html` |

### 4 ธ.ค. 2569 (2026)

| เวลา | commit | งาน |
| --- | --- | --- |
| 20:49 | `1624ea0` | สคริปต์ deploy แบบเว็บไม่ล่ม (`deploy.sh`, `install-pm2.sh`, `ecosystem.config.js`) พร้อม backup ฐานข้อมูลทุกครั้ง |
| 21:20 | `0e53654` | รองรับ server ขนาดเล็ก และรัน PM2 นอกโฟลเดอร์ releases |

### 7 ธ.ค. 2569 (2026)

| เวลา | commit | งาน |
| --- | --- | --- |
| 18:50 | `2b74208` | **ชุดสคริปต์ขึ้น server ใน `script/`** ได้แก่ |
| | | · `Install_server.sh` ตั้งค่า Ubuntu server ใหม่: สร้าง user + SSH key, ล็อก SSH (ห้าม root/password), ติดตั้ง Nginx, PostgreSQL 18, pgAdmin, Node.js 24, PM2, Certbot, UFW, Fail2ban |
| | | · `first_deploy.sh` / `deploy.sh` deploy แบบ blue/green (3000 ↔ 3001) ผ่าน nginx: backup ทุก database → migrate → build บนเครื่องผ่าน SSH tunnel → สลับแบบเว็บไม่ล่ม → rollback + restore DB อัตโนมัติถ้าล้ม |
| | | · คู่มือภาษาไทย `script/README.md` |
| 18:57 | `038ae79` | **สคริปต์ติดตั้งเครื่องมือสำหรับนักพัฒนา** `scripts/install_dev.sh` (macOS) และ `scripts/install_dev.ps1` (Windows): Git, Node.js 24, PostgreSQL 18, ฐานข้อมูล `absolute_dev`, `.env.dev`, `npm ci`, migrate + seed · เพิ่ม `.nvmrc`, `.gitattributes` · อัปเดต Timeline |
| 18:58 | `2664773` | ย้ายโฟลเดอร์ `script/` → `scripts/` (รวมกับ `scripts/build-help.ts`) และแก้ path ในสคริปต์ คู่มือ และ `.gitignore` |
| 18:59 | `751e4fa` | สคริปต์ติดตั้ง dev ตรวจเวอร์ชัน Node ที่ Prisma 7 รองรับ (20.19+, 22.12+, 24+) |
| 19:01 | `b1c656b` | สคริปต์ติดตั้ง dev ไม่ migrate / seed ฐานข้อมูลที่อยู่นอกเครื่อง (เช่น Neon) |
| 19:05 | `bee9b98` | อนุญาต install scripts ของ prisma, esbuild, fsevents (`allowScripts` ใน `package.json` รองรับ npm 12) |
| 19:10 | `2a464c5` | ย้ายเมนู **ข้อความติดต่อ** ขึ้นไปอยู่ใต้ **ภาพรวม** |
| 19:16 | `92abe27` | **เชื่อมต่อ Microsoft SharePoint** ที่ ตั้งค่าบริษัท: ตั้งค่าในหลังบ้าน เก็บในฐานข้อมูล (ไม่ใช้ .env) · client secret เข้ารหัส AES-256-GCM · ปุ่มทดสอบการเชื่อมต่อ เลือกคลังเอกสาร/โฟลเดอร์ · ตรวจการเชื่อมต่อก่อนเปิดใช้งาน · เตือน secret ใกล้หมดอายุ |
| 19:21 | `7a4d052` | แยกการเชื่อมต่อ Microsoft SharePoint เป็นหน้าของตัวเอง `/ab-admin/settings/microsoft` (เมนู ตั้งค่า › เชื่อมต่อ Microsoft) พร้อมหัวข้อคู่มือแยก · หน้า ตั้งค่าบริษัท กลับเป็นแบบเดิม |
| 19:23 | `859e8a6` | เมนูซ้าย: กลุ่ม **ตั้งค่า** → **ตั้งค่าระบบ** · เอาหัวข้อ **เว็บไซต์** ออก · **หน้าเว็บไซต์** → **จัดการหน้าเว็บ** (แก้ชื่อเมนูในคู่มือให้ตรงด้วย) |
| 19:24 | `fdb5299` | ย้ายเมนู **บริการ** และ **เนื้อหา** เข้าไปอยู่ใน **จัดการหน้าเว็บ** (วางคู่กับหน้าที่เกี่ยวข้อง) · เมนูย่อย บริการ → **บริการ (หน้า)** · แก้เส้นทางเมนูในคู่มือ |
| 19:25 | `0924120` | ย้าย **คู่มือการใช้งาน** ออกจากกลุ่มตั้งค่าระบบ ไปแยกอยู่ล่างสุดของเมนู (มีเส้นคั่น) |
| 19:31 | `aed52a9` | **สถิติการเข้าชมเว็บไซต์** ได้แก่ |
| | | · เก็บการเปิดหน้าทุกหน้าในตาราง `page_views` ไม่ใช้ cookie ไม่เก็บ IP (รหัสผู้เข้าชมเปลี่ยนทุกวัน) ไม่นับบอท ผู้ดูแลที่ล็อกอินอยู่ และ Do Not Track |
| | | · **มาจากเว็บไหน**: แยก Google, Facebook, LINE, ChatGPT ฯลฯ เว็บอื่นที่ลิงก์มา แคมเปญ UTM และเข้าตรง (รู้จัก in-app browser ของ LINE / Facebook) |
| | | · หน้าใหม่ **สถิติการเข้าชม** (`/ab-admin/stats`) ช่วง 7/30/90 วัน: ผู้เข้าชม การเข้าชม การเปิดหน้า กราฟรายวัน หน้ายอดนิยม ช่องทาง อุปกรณ์ ภาษา แคมเปญ และผู้เข้าชมขณะนี้ |

### 8 ธ.ค. 2569 (2026)

| เวลา | commit | งาน |
| --- | --- | --- |
| 00:05 | `04b3a4a` | แผนย้ายระบบ **Absolute-Design-control** มาไว้ที่ `/control-company` แบ่ง 6 เฟส (`docs/control-company/PLAN.md`) + ตั้งงานอัตโนมัติทำต่อทุก 4 ชม. |
| 00:11 | `27ff538` | **control-company เฟส 1**: ตาราง `cc_*` 13 ตาราง · ใช้ login หลังบ้าน + สิทธิ์ใหม่ "ระบบควบคุมบริษัท" · layout / เมนู / header ของระบบเดิม · ลิงก์จากเมนูหลังบ้าน |
| 00:13 | `24b5af1` | **control-company เฟส 2**: queries / actions ทั้งหมด (ทุก action ตรวจสิทธิ์) · ไฟล์ SharePoint ใช้การเชื่อมต่อในฐานข้อมูล (ยังไม่เชื่อมต่อ → เก็บในตาราง media) |
| 00:15 | `8aaa683` | **control-company เฟส 3**: ภาพรวม (กราฟ SVG) · ลูกค้า · ใบเสนอราคา · รายการใบเสนอราคา · Service Report · งานและ PO · สินค้าและสต็อก |
| 00:15 | `9f65566` | **control-company เฟส 4**: เอกสารขาย · เอกสารซื้อ · ค่าใช้จ่าย · บริหารบัญชี (สมุดรายวัน งบ รายงานภาษี) |
| 00:17 | `1136413` | **control-company เฟส 5**: หน้าพิมพ์ PDF · API สำรองข้อมูล/CSV/ไฟล์/โลโก้ · ข้อมูลตัวอย่าง `npm run db:seed:control` |
| 00:25 | `9a034fe` | **control-company เฟส 6 (ทดสอบจริง)**: build + PostgreSQL + seed + เปิดทุกหน้า 38 รายการผ่าน · แก้ข้อมูลหลุดไปถึงผู้ไม่มีสิทธิ์ · แก้ build error ของ Next 16 |
| 00:26 | `6e8e5b4` | คู่มือในระบบ หัวข้อ **ระบบควบคุมบริษัท** |
| 11:49 | `16b483d` | แก้ error ของ Next 16 ตอน `npm run dev` ที่ `connection()` ทุกหน้าของ control-company (ตัวตรวจสิทธิ์วางคู่กับหน้าแทนการครอบ · เนื้อหาแต่ละหน้าอยู่ใน `<Suspense>`) |
| 17:50 | `69c5968` | control-company: เพิ่มปุ่ม **กลับหลังบ้าน** ในเมนูด้านซ้าย (เหนือปุ่มออกจากระบบ) |

### Migration ฐานข้อมูลตามลำดับ

| migration | เพิ่มอะไร |
| --- | --- |
| `20261129172541_init` | ตารางหลังบ้านทั้งหมด (ผู้ใช้ สินค้า บริการ เนื้อหา ลูกค้า คำสั่งซื้อ ตั้งค่าบริษัท) |
| `20261130010000_i18n` | ช่องภาษาอังกฤษ (`nameEn`, `descriptionEn` ฯลฯ) |
| `20261130030000_website_cms` | ข้อความหน้าเว็บ (`site_pages`), รูป (`media`), ผลงาน (`works`), ข้อความติดต่อและไฟล์แนบ |
| `20261130050000_enquiry_workflow` | ขั้นตอนงานของข้อความติดต่อ ประวัติ (`enquiry_events`) และบันทึกภายใน |
| `20261130060000_product_website` | ข้อมูลสินค้าสำหรับหน้าเว็บ (แบรนด์ สภาพ สถานะ ประกัน รูปเพิ่มเติม ลำดับ) |
| `20261130070000_slugs` | slug ของสินค้า บริการ และกลุ่มทั้ง 3 แบบ (สร้างให้ข้อมูลเดิมอัตโนมัติ) |
| `20261207120000_microsoft_integration` | การเชื่อมต่อ Microsoft 365 / SharePoint (`microsoft_integration`, แถวเดียว) |
| `20261207130000_page_views` | สถิติการเข้าชมเว็บไซต์ (`page_views`) |
| `20261207140000_control_company` | ระบบควบคุมบริษัท: ลูกค้า ผู้จำหน่าย สินค้า ใบเสนอราคา Service Report งาน/PO เอกสาร สมุดรายวัน ไฟล์ (`cc_*`) |

## คู่มือการใช้งาน (สำหรับผู้ดูแล)

- ในหลังบ้าน: เมนู **คู่มือการใช้งาน** (`/ab-admin/help`) และปุ่ม **วิธีใช้หน้านี้** ที่เมนูซ้ายด้านล่างทุกหน้า
- หน้าแยกสำหรับส่งให้ทีมงาน: `docs/user-guide.html` (ไฟล์เดียว เปิดในเบราว์เซอร์ได้เลย)
- เนื้อหาทั้งสองที่มาจาก `lib/help.ts` แก้ที่เดียว แล้วรัน `npm run docs:help` เพื่ออัปเดตหน้าแยก

## หมายเหตุสำหรับนักพัฒนา

- โปรเจกต์นี้ใช้ Next.js 16 ซึ่ง API บางส่วนเปลี่ยนจากเวอร์ชันก่อน ดูคู่มือได้ที่ `node_modules/next/dist/docs/` (รายละเอียดใน `AGENTS.md`)
- Prisma 7 ไม่ใส่ `url` ใน `schema.prisma` แล้ว ให้ตั้งผ่าน `prisma.config.ts` แทน
- Prisma Client ถูก generate ไปที่ `generated/prisma` (ไม่อยู่ใน git) และ import ผ่าน `@/generated/prisma/client`
- Prisma 7 ไม่ generate client ให้อัตโนมัติหลัง `migrate dev` แล้ว แต่ `npm install`, `npm run build` และ `npm run db:seed` สั่ง `prisma generate` ให้เอง หลังแก้ schema ให้รัน `npm run db:generate`
- หลังดึงโค้ดใหม่ที่มี migration เพิ่ม ให้รัน `npm run db:migrate` (และ `npm run db:seed` ถ้าต้องการข้อมูลตัวอย่างใหม่) แล้วลบ `.next` ก่อน `npm run dev`
