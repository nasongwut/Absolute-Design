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
- [ ] **1 ฐานข้อมูล + โครง**: Prisma models `Cc*` + migration `20261207140000_control_company` · `lib/control/db.ts` · สิทธิ์ `control` · proxy ให้ `/control-company` ต้องล็อกอิน · root layout + CSS + เมนู + หน้า overview ชั่วคราว · ลิงก์จากเมนูหลังบ้าน
- [ ] **2 lib + components**: `lib/control/{queries,forms,util}.ts` · `lib/control/actions/*` · `components/control/*` (ui, icons, actions/*, docs/*)
- [ ] **3 หน้าหลัก**: overview (กราฟ CSS) · customers · quotations (+actions) · services · jobs · inventory · register
- [ ] **4 เอกสาร**: docs/sales · buy · expenses · accounts ([type] + nav)
- [ ] **5 พิมพ์ + API + ไฟล์**: print/quotations · print/services · export CSV · files (SharePoint จาก DB) · โลโก้ลูกค้า · seed
- [ ] **6 ตรวจ + เอกสาร**: typecheck · eslint · ทดสอบ migration กับ Postgres (PGlite) · คู่มือในระบบ · README Timeline

## บันทึกความคืบหน้า
(แต่ละเฟสเขียน: วันเวลา · commit · หมายเหตุ/สิ่งที่ค้าง)
