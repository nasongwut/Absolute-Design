-- ตั้งค่าการจัดเก็บข้อมูล: path ย่อยของเอกสารแต่ละประเภท (ต่อจาก Root path = folderPath)
ALTER TABLE "microsoft_integration" ADD COLUMN "storagePaths" JSONB NOT NULL DEFAULT '{}';
