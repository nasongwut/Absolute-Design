-- เก็บไฟล์ใน OneDrive ของบัญชีองค์กรได้ (นอกจาก SharePoint)
ALTER TABLE "microsoft_integration"
    ADD COLUMN "storage" TEXT NOT NULL DEFAULT 'sharepoint',
    ADD COLUMN "oneDriveUser" TEXT NOT NULL DEFAULT '';
