-- ข้อมูลสินค้าสำหรับหน้าเว็บ /products
-- CreateEnum
CREATE TYPE "ProductCondition" AS ENUM ('new', 'used');

-- CreateEnum
CREATE TYPE "ProductAvailability" AS ENUM ('in_stock', 'enquire', 'out_of_stock');

-- AlterTable
ALTER TABLE "products" ADD COLUMN "brand" TEXT NOT NULL DEFAULT '',
ADD COLUMN "condition" "ProductCondition" NOT NULL DEFAULT 'new',
ADD COLUMN "conditionDetail" TEXT NOT NULL DEFAULT '',
ADD COLUMN "conditionDetailEn" TEXT NOT NULL DEFAULT '',
ADD COLUMN "availability" "ProductAvailability" NOT NULL DEFAULT 'enquire',
ADD COLUMN "showPrice" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "priceNote" TEXT NOT NULL DEFAULT '',
ADD COLUMN "priceNoteEn" TEXT NOT NULL DEFAULT '',
ADD COLUMN "showStock" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "warrantyMonths" INTEGER,
ADD COLUMN "warrantyProvider" TEXT NOT NULL DEFAULT '',
ADD COLUMN "warrantyTerms" TEXT NOT NULL DEFAULT '',
ADD COLUMN "warrantyTermsEn" TEXT NOT NULL DEFAULT '',
ADD COLUMN "manufactureYear" INTEGER,
ADD COLUMN "gallery" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0;
