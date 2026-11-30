-- slug สำหรับลิงก์หน้าเว็บ (สินค้า บริการ และกลุ่มต่าง ๆ)
-- ข้อมูลเดิมได้ slug อัตโนมัติจากชื่อภาษาอังกฤษ (ไม่มีใช้ชื่อไทย / SKU / รหัสบริการ) ชื่อซ้ำจะต่อท้ายด้วย -2, -3, ...

CREATE FUNCTION pg_temp.slugify(t text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT trim(both '-' from left(trim(both '-' from regexp_replace(lower(coalesce(t, '')), '[^a-z0-9฀-๿]+', '-', 'g')), 70))
$$;

-- AddColumn
ALTER TABLE "products" ADD COLUMN "slug" TEXT;
ALTER TABLE "categories" ADD COLUMN "slug" TEXT;
ALTER TABLE "services" ADD COLUMN "slug" TEXT;
ALTER TABLE "service_groups" ADD COLUMN "slug" TEXT;
ALTER TABLE "content_categories" ADD COLUMN "slug" TEXT;

-- Backfill
UPDATE "products" AS t SET "slug" = s.v FROM (
  SELECT id, base || CASE WHEN rn > 1 THEN '-' || rn ELSE '' END AS v FROM (
    SELECT id, base, row_number() OVER (PARTITION BY base ORDER BY "createdAt", id) AS rn FROM (
      SELECT id, "createdAt", coalesce(nullif(pg_temp.slugify(coalesce(nullif("nameEn", ''), "name")), ''), pg_temp.slugify("sku"), 'product') AS base FROM "products"
    ) a
  ) b
) s WHERE t.id = s.id;

UPDATE "services" AS t SET "slug" = s.v FROM (
  SELECT id, base || CASE WHEN rn > 1 THEN '-' || rn ELSE '' END AS v FROM (
    SELECT id, base, row_number() OVER (PARTITION BY base ORDER BY "createdAt", id) AS rn FROM (
      SELECT id, "createdAt", coalesce(nullif(pg_temp.slugify(coalesce(nullif("nameEn", ''), "name")), ''), pg_temp.slugify("code"), 'service') AS base FROM "services"
    ) a
  ) b
) s WHERE t.id = s.id;

UPDATE "categories" AS t SET "slug" = s.v FROM (
  SELECT id, base || CASE WHEN rn > 1 THEN '-' || rn ELSE '' END AS v FROM (
    SELECT id, base, row_number() OVER (PARTITION BY base ORDER BY "createdAt", id) AS rn FROM (
      SELECT id, "createdAt", coalesce(nullif(pg_temp.slugify(coalesce(nullif("nameEn", ''), "name")), ''), 'category') AS base FROM "categories"
    ) a
  ) b
) s WHERE t.id = s.id;

UPDATE "service_groups" AS t SET "slug" = s.v FROM (
  SELECT id, base || CASE WHEN rn > 1 THEN '-' || rn ELSE '' END AS v FROM (
    SELECT id, base, row_number() OVER (PARTITION BY base ORDER BY "createdAt", id) AS rn FROM (
      SELECT id, "createdAt", coalesce(nullif(pg_temp.slugify(coalesce(nullif("nameEn", ''), "name")), ''), 'group') AS base FROM "service_groups"
    ) a
  ) b
) s WHERE t.id = s.id;

UPDATE "content_categories" AS t SET "slug" = s.v FROM (
  SELECT id, base || CASE WHEN rn > 1 THEN '-' || rn ELSE '' END AS v FROM (
    SELECT id, base, row_number() OVER (PARTITION BY base ORDER BY "createdAt", id) AS rn FROM (
      SELECT id, "createdAt", coalesce(nullif(pg_temp.slugify(coalesce(nullif("nameEn", ''), "name")), ''), 'category') AS base FROM "content_categories"
    ) a
  ) b
) s WHERE t.id = s.id;

-- AlterColumn
ALTER TABLE "products" ALTER COLUMN "slug" SET NOT NULL;
ALTER TABLE "categories" ALTER COLUMN "slug" SET NOT NULL;
ALTER TABLE "services" ALTER COLUMN "slug" SET NOT NULL;
ALTER TABLE "service_groups" ALTER COLUMN "slug" SET NOT NULL;
ALTER TABLE "content_categories" ALTER COLUMN "slug" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "products_slug_key" ON "products"("slug");
CREATE UNIQUE INDEX "categories_slug_key" ON "categories"("slug");
CREATE UNIQUE INDEX "services_slug_key" ON "services"("slug");
CREATE UNIQUE INDEX "service_groups_slug_key" ON "service_groups"("slug");
CREATE UNIQUE INDEX "content_categories_slug_key" ON "content_categories"("slug");
