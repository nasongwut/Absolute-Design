-- รวมสินค้าเป็นชุดเดียวกัน: ทุกสินค้าบนเว็บ (products) มี Part No. ในระบบควบคุมบริษัท (cc_products)
-- ใช้ใน seed (prisma/seed.ts, scripts/control-seed.mjs) — รันซ้ำได้
-- เนื้อหาเดิมอยู่ใน migration 20261208160000_unify_products ด้วย ซึ่ง "ห้ามแก้" (อาจ apply บน production แล้ว)
-- ไฟล์นี้จึงต่างจาก migration ที่ขั้น 1 เท่านั้น:
--   migration เทียบ SKU กับ Part No. แบบไม่สนตัวพิมพ์ ถ้ามีสินค้าบนเว็บ 2 ตัวที่ SKU ต่างกันแค่ตัวพิมพ์ (เช่น "ab-1" กับ "AB-1")
--   ทั้งคู่จะได้ ccProductId เดียวกัน → ชน unique ("ccProductId") ในทางปฏิบัติไม่เกิด เพราะ SKU ที่สร้าง/แก้ในหลังบ้าน
--   ถูกแปลงเป็นตัวพิมพ์ใหญ่เสมอ (lib/products.ts: sku.toUpperCase()) และ sku เป็น unique จึงไม่มี SKU ที่ต่างกันแค่ตัวพิมพ์
--   แต่ข้อมูลที่ seed / import เองอาจมี จึงให้ขั้น 1 ที่นี่เลือกคู่ที่ไม่ซ้ำทั้งสองฝั่งด้วย DISTINCT ON:
--   Part No. หนึ่งตัว → สินค้าบนเว็บได้ตัวเดียว (ตรงตัวพิมพ์ก่อน แล้วตาม id) และสินค้าหนึ่งตัว → Part No. ตัวเดียว
-- 1) ผูกสินค้าบนเว็บกับ Part No. ที่ตรงกับ SKU (ยังไม่ผูกกับสินค้าอื่น) — หนึ่งต่อหนึ่ง
UPDATE "products" p SET "ccProductId" = m."cid"
FROM (
  SELECT DISTINCT ON (per_cc."pid") per_cc."pid", per_cc."cid"
  FROM (
    SELECT DISTINCT ON (c."id") c."id" AS "cid", x."id" AS "pid", (c."partNo" = x."sku") AS "exact"
    FROM "cc_products" c
    JOIN "products" x ON upper(c."partNo") = upper(x."sku")
    WHERE x."ccProductId" IS NULL
      AND NOT EXISTS (SELECT 1 FROM "products" y WHERE y."ccProductId" = c."id")
    ORDER BY c."id", (c."partNo" = x."sku") DESC, x."id"
  ) per_cc
  ORDER BY per_cc."pid", per_cc."exact" DESC, per_cc."cid"
) m
WHERE p."id" = m."pid";
-- 2) สินค้าบนเว็บที่ยังไม่มี Part No. → สร้างในระบบควบคุมบริษัท (คงเหลือยืนยัน = สต็อกเดิมบนเว็บ)
INSERT INTO "cc_products" ("id", "partNo", "description", "stockQty", "reservedQty", "condition", "publishable", "createdAt", "updatedAt")
SELECT 'web_' || p."id", p."sku", p."name", p."stock", 0,
       CASE WHEN p."condition"::text = 'used' THEN 'Used' ELSE 'New' END, true, now(), now()
FROM "products" p
WHERE p."ccProductId" IS NULL
  AND NOT EXISTS (SELECT 1 FROM "cc_products" c WHERE upper(c."partNo") = upper(p."sku"))
ON CONFLICT DO NOTHING;
UPDATE "products" p SET "ccProductId" = 'web_' || p."id"
WHERE p."ccProductId" IS NULL AND EXISTS (SELECT 1 FROM "cc_products" c WHERE c."id" = 'web_' || p."id");
-- 3) Part No. ที่มีสินค้าบนเว็บ = เผยแพร่ได้ · สต็อกบนเว็บ = พร้อมขาย (คงเหลือยืนยัน − จองแล้ว)
UPDATE "cc_products" c SET "publishable" = true
FROM "products" p WHERE p."ccProductId" = c."id" AND NOT c."publishable" AND p."isActive";
UPDATE "products" p SET "stock" = GREATEST(0, COALESCE(c."stockQty", 0) - c."reservedQty")
FROM "cc_products" c WHERE p."ccProductId" = c."id";
