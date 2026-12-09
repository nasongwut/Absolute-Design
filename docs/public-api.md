# Public API สำหรับหน้าเว็บไซต์ (2 ภาษา)

API อ่านอย่างเดียว ไม่ต้องล็อกอิน ใช้ดึงข้อมูลไปแสดงบนเว็บไซต์ภาษาไทยและภาษาอังกฤษ

- คืนเฉพาะข้อมูลที่เปิดเผยได้: สินค้าและบริการที่เปิดขาย, เนื้อหาที่เผยแพร่แล้ว
- ไม่เปิดเผยจำนวนสต็อกจริง: `stockStatus` (ok / low / out) ส่งเฉพาะสินค้าที่ตั้ง "แสดงจำนวน" ไว้ ไม่งั้นเป็น `null`
- `price` เป็น `null` เมื่อหน้าเว็บตั้งไม่ให้แสดงราคา (สินค้า: ตั้งรายสินค้า · บริการ: ตั้งที่ จัดการหน้าเว็บ › บริการ)
- เรียกจากโดเมนอื่นได้ (CORS `*`) และแคชที่ CDN ได้ 60 วินาที
- รูป (`imageUrl` ของสินค้า/บริการ, `coverUrl` ของเนื้อหา) เป็นอย่างใดอย่างหนึ่ง:
  - `""` = ไม่มีรูป
  - path บนโดเมนเว็บไซต์ เช่น `/media/product/<id>?v=<เวลาแก้ไข>` (รูปที่เก็บในระบบ) — เรียกจากโดเมนอื่นให้ต่อท้ายโดเมนเว็บไซต์เอง ไฟล์แคชได้ยาวเพราะ `v` เปลี่ยนเมื่อแก้รูป
  - ลิงก์เต็ม `https://...` (รูปจากที่อื่น)
  - API ไม่ส่งรูปแบบ data URL ฝังในคำตอบอีกต่อไป

## เลือกภาษา

| วิธี | ตัวอย่าง |
| --- | --- |
| query `lang` (แนะนำ) | `/api/public/products?lang=en` |
| header `Accept-Language` | ถ้าไม่ส่ง `lang` จะเลือกจากภาษาของเบราว์เซอร์ |
| ค่าอื่น / ไม่ส่งอะไรเลย | ภาษาไทย (`th`) |

ภาษาที่รองรับ: `th` (ภาษาหลัก), `en` ตั้งค่าไว้ที่ `lib/i18n.ts`

**ข้อความที่ยังไม่ได้แปล** จะได้ภาษาไทยแทน และฟิลด์ `translated` เป็น `false` หน้าเว็บอาจใช้แสดงป้าย "Available in Thai only" ได้

เนื้อหา (contents) แสดงทั้งเรื่องเป็นภาษาเดียว ถ้ายังไม่มีฉบับภาษาอังกฤษครบทั้งหัวข้อและเนื้อหา จะได้ฉบับไทยทั้งเรื่อง (ไม่ปนสองภาษา)

## รูปแบบคำตอบ

```json
{ "locale": "en", "data": { ... } }
```

ไม่พบข้อมูล → HTTP 404

```json
{ "locale": "en", "error": "Not found" }
```

## Endpoints

| Method & Path | คำอธิบาย | Query |
| --- | --- | --- |
| `GET /api/public/company` | ข้อมูลบริษัท ติดต่อ ที่อยู่ พิกัด เวลาทำการ | `lang` |
| `GET /api/public/categories` | กลุ่มสินค้า + จำนวนสินค้าที่เปิดขาย | `lang` |
| `GET /api/public/products` | สินค้าที่เปิดขาย ใหม่สุดก่อน | `lang`, `category` (id กลุ่ม) |
| `GET /api/public/products/{id หรือ SKU}` | สินค้า 1 รายการ เช่น `/products/DESK-120` | `lang` |
| `GET /api/public/service-groups` | กลุ่มการให้บริการ + จำนวนบริการ | `lang` |
| `GET /api/public/services` | บริการที่เปิดให้บริการ | `lang`, `group` (id กลุ่ม) |
| `GET /api/public/services/{id หรือรหัสบริการ}` | บริการ 1 รายการ เช่น `/services/SV-WALL` | `lang` |
| `GET /api/public/content-categories` | กลุ่มเนื้อหา + จำนวนที่เผยแพร่แล้ว | `lang` |
| `GET /api/public/contents` | เนื้อหาที่เผยแพร่ ใหม่สุดก่อน (ไม่มี `body`) | `lang`, `category`, `page` (เริ่ม 1), `pageSize` (1–50, ค่าเริ่มต้น 12) |
| `GET /api/public/contents/{slug}` | เนื้อหาเต็ม 1 เรื่อง | `lang` |

### ตัวอย่าง

`GET /api/public/products/DESK-120?lang=en`

```json
{
  "locale": "en",
  "data": {
    "id": "cm...",
    "sku": "DESK-120",
    "name": "Oak Work Desk 120 cm",
    "description": "Solid oak top, black powder-coated steel legs, 80 kg load capacity.",
    "price": 2490,
    "imageUrl": "",
    "stockStatus": "ok",
    "category": { "id": "cm...", "name": "Desks" },
    "translated": true
  }
}
```

`price` เป็น `null` เมื่อสินค้าตั้งไม่ให้แสดงราคา ("ติดต่อสอบถามราคา") · ไม่มีจำนวนสต็อกจริง ราคาซื้อ หรือข้อมูลภายในของระบบควบคุมบริษัทใน API สาธารณะ

`GET /api/public/services/SV-WALL?lang=en`

```json
{
  "locale": "en",
  "data": {
    "code": "SV-WALL",
    "name": "Wall Shelf Installation",
    "price": 690,
    "durationMin": 90,
    "durationText": "1 hr 30 min",
    "group": { "id": "cm...", "name": "Installation & Assembly" },
    "translated": true
  }
}
```

บริการ: `price` เป็น `null` เมื่อหน้าเว็บตั้งไม่แสดงราคาบริการ

`GET /api/public/contents?lang=en&page=1&pageSize=12`

```json
{
  "locale": "en",
  "pagination": { "page": 1, "pageSize": 12, "total": 2, "totalPages": 1 },
  "data": [
    {
      "slug": "year-end-sale-2026",
      "title": "Year-end Sale: Up to 30% Off Storewide",
      "excerpt": "Desks, chairs and accessories on sale until 31 December.",
      "coverUrl": "",
      "publishedAt": "2026-11-30T00:00:00.000Z",
      "category": { "id": "cm...", "name": "News & Promotions" },
      "translated": true
    }
  ]
}
```

`GET /api/public/company?lang=en` (บางส่วน)

```json
{
  "locale": "en",
  "data": {
    "name": "Absolute Design Co., Ltd.",
    "address": "...",
    "location": { "lat": 13.75, "lng": 100.5 },
    "hours": [{ "day": "Monday", "open": true, "from": "09:00", "to": "18:00" }],
    "hoursSummary": ["Monday–Friday 09:00–18:00", "Saturday–Sunday Closed"],
    "hoursNote": "Closed on public holidays"
  }
}
```

## ใช้ในโปรเจกต์เดียวกัน (Next.js Server Component)

ถ้าหน้าเว็บอยู่ในโปรเจกต์นี้ ไม่ต้องเรียกผ่าน HTTP เรียกฟังก์ชันตรงได้เลย (ได้ type ครบ):

```tsx
// app/[lang]/products/page.tsx
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n";
import { listProducts } from "@/lib/site/queries";

export default async function ProductsPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const products = await listProducts(lang);
  return (
    <ul>
      {products.map((p) => (
        <li key={p.id}>{p.name} — {p.price}</li>
      ))}
    </ul>
  );
}
```

ฟังก์ชันทั้งหมดอยู่ใน `lib/site/queries.ts`: `getCompany`, `listCategories`, `listProducts`, `getProduct`, `listServiceGroups`, `listServices`, `getService`, `listContentCategories`, `listContents`, `getContent`

ตัวช่วยภาษาใน `lib/i18n.ts`: `LOCALES`, `DEFAULT_LOCALE`, `isLocale`, `toLocale`, `negotiateLocale` (เลือกภาษาจาก Accept-Language), `INTL_LOCALE` (ใช้กับ `Intl.NumberFormat` / `Intl.DateTimeFormat`)

## การกรอกข้อมูล 2 ภาษาในหลังบ้าน

| เมนู | ฟิลด์ภาษาอังกฤษ |
| --- | --- |
| สินค้า / บริการ | ชื่อ (English), รายละเอียด (English) |
| กลุ่มสินค้า / กลุ่มการให้บริการ / กลุ่มเนื้อหา | ชื่อกลุ่ม (English), คำอธิบาย (English) |
| เนื้อหา | แท็บ English: หัวข้อ คำโปรย เนื้อหา (เผยแพร่ได้เมื่อครบทั้งหัวข้อและเนื้อหา หรือว่างทั้งคู่) |
| ตั้งค่าบริษัท | ชื่อบริษัท (อังกฤษ), ที่อยู่ (อังกฤษ), หมายเหตุเวลาทำการ (อังกฤษ) |

ในฐานข้อมูล ฟิลด์ปกติเป็นภาษาไทย ฟิลด์ที่ลงท้ายด้วย `En` เป็นภาษาอังกฤษ (เช่น `name` / `nameEn`)
