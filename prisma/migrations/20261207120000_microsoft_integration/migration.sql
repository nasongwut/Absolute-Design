-- การเชื่อมต่อ Microsoft 365 (SharePoint) ตั้งค่าจากหลังบ้าน (แถวเดียว id = 1)
-- CreateTable
CREATE TABLE "microsoft_integration" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "tenantId" TEXT NOT NULL DEFAULT '',
    "clientId" TEXT NOT NULL DEFAULT '',
    "clientSecretEnc" TEXT NOT NULL DEFAULT '',
    "clientSecretHint" TEXT NOT NULL DEFAULT '',
    "secretExpiresAt" TIMESTAMP(3),
    "siteUrl" TEXT NOT NULL DEFAULT '',
    "siteId" TEXT NOT NULL DEFAULT '',
    "siteName" TEXT NOT NULL DEFAULT '',
    "driveId" TEXT NOT NULL DEFAULT '',
    "driveName" TEXT NOT NULL DEFAULT '',
    "folderPath" TEXT NOT NULL DEFAULT '',
    "lastTestAt" TIMESTAMP(3),
    "lastTestOk" BOOLEAN,
    "lastTestMessage" TEXT NOT NULL DEFAULT '',
    "updatedBy" TEXT NOT NULL DEFAULT '',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "microsoft_integration_pkey" PRIMARY KEY ("id")
);
