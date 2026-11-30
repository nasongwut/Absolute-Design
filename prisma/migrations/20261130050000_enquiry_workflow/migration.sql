-- ขั้นตอนการดำเนินงานของข้อความติดต่อ
-- "อ่านแล้ว" (read) เดิม เปลี่ยนชื่อเป็น "กำลังพิจารณา" (reviewing) ข้อมูลเดิมไม่หาย
ALTER TYPE "EnquiryStatus" RENAME VALUE 'read' TO 'reviewing';
ALTER TYPE "EnquiryStatus" ADD VALUE 'contacted' AFTER 'reviewing';
ALTER TYPE "EnquiryStatus" ADD VALUE 'quoted' AFTER 'contacted';
ALTER TYPE "EnquiryStatus" ADD VALUE 'in_progress' AFTER 'quoted';
ALTER TYPE "EnquiryStatus" ADD VALUE 'cancelled' AFTER 'done';

-- AlterTable
ALTER TABLE "enquiries" ADD COLUMN "note" TEXT NOT NULL DEFAULT '',
ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "enquiry_events" (
    "id" TEXT NOT NULL,
    "enquiryId" TEXT NOT NULL,
    "status" "EnquiryStatus" NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "byName" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enquiry_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "enquiry_events_enquiryId_createdAt_idx" ON "enquiry_events"("enquiryId", "createdAt");

-- AddForeignKey
ALTER TABLE "enquiry_events" ADD CONSTRAINT "enquiry_events_enquiryId_fkey" FOREIGN KEY ("enquiryId") REFERENCES "enquiries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
