-- ปรับปรุงความปลอดภัย (รายงานตรวจสอบ 8 ธ.ค. 2569)
-- idle timeout ของ session
ALTER TABLE "admin_sessions" ADD COLUMN "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- ไฟล์ภายในห้ามเสิร์ฟผ่าน /media/[id]
ALTER TABLE "media" ADD COLUMN "isPublic" BOOLEAN NOT NULL DEFAULT true;
UPDATE "media" m SET "isPublic" = false
WHERE EXISTS (SELECT 1 FROM "cc_files" f WHERE f."driveItemId" = 'media_' || m."id")
   OR EXISTS (SELECT 1 FROM "cc_customers" c WHERE c."logoDriveItemId" = 'media_' || m."id");

-- บันทึกเหตุการณ์ด้านความปลอดภัย
CREATE TABLE "admin_audit_logs" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "action" TEXT NOT NULL,
    "actorId" TEXT,
    "actorEmail" TEXT NOT NULL DEFAULT '',
    "target" TEXT NOT NULL DEFAULT '',
    "ip" TEXT NOT NULL DEFAULT '',
    "userAgent" TEXT NOT NULL DEFAULT '',
    "detail" JSONB NOT NULL DEFAULT '{}',
    CONSTRAINT "admin_audit_logs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "admin_audit_logs_createdAt_idx" ON "admin_audit_logs"("createdAt");
CREATE INDEX "admin_audit_logs_action_createdAt_idx" ON "admin_audit_logs"("action", "createdAt");
CREATE INDEX "admin_audit_logs_target_action_createdAt_idx" ON "admin_audit_logs"("target", "action", "createdAt");
CREATE INDEX "admin_audit_logs_ip_action_createdAt_idx" ON "admin_audit_logs"("ip", "action", "createdAt");
