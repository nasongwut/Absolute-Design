# แผนย้ายระบบ Absolute-Design-control → /control-company

ต้นทาง: `/Users/songwutnakorncupta/Desktop/Absolute-Design-control` (Next 15 + Prisma 6 + next-auth + SharePoint ผ่าน .env)
ปลายทาง: โปรเจกต์นี้ ที่ `http://localhost:3000/control-company/...` (Next 16 + Prisma 7)

> ไฟล์นี้คือ "สมุดงาน" — ทุกเฟสทำเสร็จแล้ว commit ทันที และติ๊ก [x] ที่นี่
> ถ้างานค้าง (token หมด) รอบถัดไปให้อ่านไฟล์นี้แล้วทำ **เฟสแรกที่ยังไม่ติ๊ก** ต่อ
> กติกา: ทุก commit ต้อง typecheck + eslint ผ่าน (โค้ดไม่พังระหว่างทาง) · ห้ามแก้ไฟล์ในโฟลเดอร์ต้นทาง · ห้าม push

## การตัดสินใจหลัก
| เรื่อง | ต้นทาง | ปลายทาง |
|---|---|---|
| ตาราง | `Customer`, `Product`, `File`, `User` ... (ชนกับของเดิม) | model ขึ้นต้น `Cc` ตาราง `cc_*` enum `Cc*` · โค้ดเรียกผ่าน `lib/control/db.ts` ด้วยชื่อเดิม (`prisma.customer` → `cc_customers`) |
| Login | next-auth (Microsoft Entra) | ใช้ระบบเข้าสู่ระบบหลังบ้านเดิม (`admin_session`) + สิทธิ์ใหม่ `control` "ระบบควบคุมบริษัท" · ผู้สร้างเอกสาร = ผู้ดูแลที่ล็อกอิน |
| SharePoint | env `AZURE_*`, `SHAREPOINT_*` + mock | ใช้การเชื่อมต่อที่เก็บในฐานข้อมูล (`/ab-admin/settings/microsoft`, `lib/microsoft/*`) · ยังไม่เชื่อมต่อ → โลโก้ลูกค้าเก็บในตาราง `media` แทน |
| กราฟ | recharts | กราฟ CSS แบบเดียวกับหน้าภาพรวมหลังบ้าน (ไม่เพิ่ม dependency) |
| CSS | `globals.css` ของต้นทาง | root layout แยก `app/(control)` จึงไม่ปนกับเว็บไซต์/หลังบ้าน |
| Next 16 | — | หน้าใช้ข้อมูลจากฐานข้อมูลอยู่ใน `<Suspense>` + `connection()` (cacheComponents) |
| Seed | `prisma/seed.mjs` | `scripts/control-seed.ts` (dev เท่านั้น) |

## หน้า (ต้องมีครบ)
`/control-company` → overview · overview · customers · quotations · services · jobs · inventory · register ·
docs/sales/[type] · docs/buy/[type] · docs/expenses/[type] · docs/accounts/[type] · print/quotations/[id] · print/services/[id]
(`/login` ของต้นทาง → ใช้ `/admin-login?next=/control-company` แทน)

API: `/api/control-company/export/[name]` (CSV) · `/api/control-company/files` · `/api/control-company/files/[id]/download` · `/api/control-company/customers/[id]/logo`

## เฟส
- [x] **1 ฐานข้อมูล + โครง**: Prisma models `Cc*` + migration `20261207140000_control_company` · `lib/control/db.ts` · สิทธิ์ `control` · proxy ให้ `/control-company` ต้องล็อกอิน · root layout + CSS + เมนู + หน้า overview ชั่วคราว · ลิงก์จากเมนูหลังบ้าน
- [x] **2 lib + components**: `lib/control/{queries,forms,util}.ts` · `lib/control/actions/*` · `components/control/*` (ui, icons, actions/*, docs/*)
- [x] **3 หน้าหลัก**: overview (กราฟ CSS) · customers · quotations (+actions) · services · jobs · inventory · register
- [x] **4 เอกสาร**: docs/sales · buy · expenses · accounts ([type] + nav)
- [x] **5 พิมพ์ + API + ไฟล์**: print/quotations · print/services · export CSV · files (SharePoint จาก DB) · โลโก้ลูกค้า · seed
- [x] **6 ตรวจ + เอกสาร**: typecheck · eslint · ทดสอบ migration กับ Postgres (PGlite) · คู่มือในระบบ · README Timeline

## วิธีตรวจและสร้าง Prisma client (ทุกเฟส)
- สร้าง client ใหม่ได้เองโดยไม่ต้องดาวน์โหลด engine (ใช้ได้ทั้งบน Mac และ sandbox):
  `PRISMA_SCHEMA_ENGINE_BINARY=/bin/true PRISMA_ENGINES_CHECKSUM_IGNORE_MISSING=1 DATABASE_URL=postgresql://x:y@localhost:5432/z ./node_modules/.bin/prisma generate`
- typecheck: `./node_modules/.bin/tsc --noEmit -p tsconfig.json` (ไม่สนใจเฉพาะ `Cannot find name 'PageProps'/'LayoutProps'` ถ้าไม่มี .next/types)
- lint: `./node_modules/.bin/eslint <ไฟล์ที่แก้>`
- ย้ายไฟล์: `python3 docs/control-company/port.py <src ใต้ control/src> <ปลายทาง> ...` แล้วแก้ส่วนที่เหลือด้วยมือ
  (port.py ใส่ `requireControl()` ใน server action และ `controlApiDenied()` ใน API ให้อัตโนมัติ — ตรวจว่า action ที่อ่านอย่างเดียวได้ "view")

## บันทึกความคืบหน้า
- 08/12 00:11 · เฟส 1 · `27ff538` · ตาราง cc_* 13 ตาราง + enum 8 (ทดสอบบน Postgres แล้ว) · lib/control/db.ts · session/สิทธิ์ `control` · proxy · layout + CSS + header + rail + logout · overview ชั่วคราว · เมนู "ระบบควบคุมบริษัท" ในหลังบ้าน · port.py
  - ค้าง: ปุ่ม "ดาวน์โหลดไฟล์สำรอง" ใน header ชี้ไป `/api/control-company/export/all` (สร้างในเฟส 5)
- 08/12 00:13 · เฟส 2 · `24b5af1` · queries / forms / actions ทั้งหมด (ทุก action ตรวจสิทธิ์) · lib/control/graph.ts ใช้ SharePoint จากฐานข้อมูล (ไม่เชื่อมต่อ → เก็บไฟล์ในตาราง media) · components ทั้งหมด · typecheck + eslint ผ่าน
- 08/12 00:15 · เฟส 3 · `8aaa683` · overview (กราฟ SVG) · customers · quotations (+actions, ผู้สร้าง = ผู้ดูแลที่ล็อกอิน) · services · jobs · inventory · register · ทุกหน้า await connection() · typecheck + eslint ผ่าน
- 08/12 00:15 · เฟส 4 · `9f65566` · docs/sales · buy · expenses · accounts (layout + nav + [type]) · typecheck + eslint ผ่าน
- 08/12 00:17 · เฟส 5 · `1136413` · print (ไม่มีหัวเว็บ/เมนู) · API export/files/download/logo (ตรวจสิทธิ์) · หน้าอยู่ใน route group (main) URL เท่าเดิม · seed `npm run db:seed:control` (ไม่รันกับฐานข้อมูลนอกเครื่อง) · typecheck + eslint ผ่าน
- 08/12 00:26 · เฟส 6 · `9a034fe` `6e8e5b4` · ทดสอบจริง: build production ผ่าน · PostgreSQL จริง + migration ครบ 9 ชุด + seed (รันซ้ำได้ · ไม่รันกับฐานข้อมูลนอกเครื่อง) ·
  เปิดทุกหน้า/ทุก API ด้วยเจ้าของระบบ 38 รายการ ผ่านทั้งหมด · ผู้ไม่มีสิทธิ์: หน้าแจ้งไม่มีสิทธิ์และไม่ได้รับข้อมูล, API ตอบ 403, ไม่ login: redirect / 401
  - พบและแก้: ข้อมูลหลุดไปกับ response ของผู้ไม่มีสิทธิ์ (ตรวจสิทธิ์แค่ใน layout) · `export const dynamic` ใช้ไม่ได้กับ cacheComponents
  - หมายเหตุ: /api/control-company/files (รายการไฟล์) ต้องเชื่อมต่อ SharePoint ก่อน — ยังไม่เชื่อมต่อตอบ 500 พร้อมข้อความแนะนำ (ไฟล์แนบ/โลโก้ใช้ฐานข้อมูลแทนได้)

**สถานะ: ย้ายครบทุกเฟสแล้ว**
- 08/12 11:49 · แก้ไขหลังส่งมอบ · `16b483d` · error ใน `npm run dev` ที่ connection(): guard วางคู่กับหน้า + แต่ละหน้าห่อเนื้อหาด้วย <Suspense> (ทดสอบ dev + build แล้ว) — หน้าใหม่ในอนาคตให้ทำแบบเดียวกัน
- 08/12 17:50 · แก้ไขหลังส่งมอบ · `69c5968` · เพิ่มปุ่ม "กลับหลังบ้าน" (/ab-admin) ในเมนูด้านซ้ายของ /control-company
