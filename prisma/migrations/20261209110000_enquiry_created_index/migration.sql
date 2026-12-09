-- ฟอร์มติดต่อนับจำนวนต่อชั่วโมง/ต่อ IP และงานลบข้อมูลตามระยะเก็บ (PDPA) ใช้ createdAt
CREATE INDEX "enquiries_createdAt_idx" ON "enquiries"("createdAt");
CREATE INDEX "enquiries_ip_createdAt_idx" ON "enquiries"("ip", "createdAt");
