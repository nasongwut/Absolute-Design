-- ข้อมูลสินค้าชุดเดียวกัน (เนื้อหาเดียวกับ prisma/sql/unify-products.sql)
-- รวมสินค้าเป็นชุดเดียวกัน: ทุกสินค้าบนเว็บ (products) มี Part No. ในระบบควบคุมบริษัท (cc_products)
-- ใช้ใน migration 20261208160000_unify_products และ seed (รันซ้ำได้)
-- 1) ผูกสินค้าบนเว็บกับ Part No. ที่ตรงกับ SKU (ยังไม่ผูกกับสินค้าอื่น)
UPDATE "products" p SET "ccProductId" = c."id"
FROM "cc_products" c
WHERE p."ccProductId" IS NULL AND upper(c."partNo") = upper(p."sku")
  AND NOT EXISTS (SELECT 1 FROM "products" x WHERE x."ccProductId" = c."id");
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
