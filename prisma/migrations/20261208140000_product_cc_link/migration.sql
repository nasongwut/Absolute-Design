-- ผูกสินค้าบนเว็บไซต์กับสินค้าในระบบควบคุมบริษัท (สต็อกบนเว็บ = พร้อมขาย ของ Part No.)
-- + แยกสินค้าในระบบควบคุมบริษัทเป็น เผยแพร่ได้ / เผยแพร่ไม่ได้ (ค่าเริ่มต้น = ไม่ได้)
ALTER TABLE "cc_products" ADD COLUMN "publishable" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "products" ADD COLUMN "ccProductId" TEXT;

CREATE UNIQUE INDEX "products_ccProductId_key" ON "products"("ccProductId");

ALTER TABLE "products" ADD CONSTRAINT "products_ccProductId_fkey" FOREIGN KEY ("ccProductId") REFERENCES "cc_products"("id") ON DELETE SET NULL ON UPDATE CASCADE;
