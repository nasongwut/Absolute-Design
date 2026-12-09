-- ไฟล์ที่ระบบควบคุมบริษัทเก็บในตาราง media (ตอนยังไม่เชื่อมต่อ SharePoint) ต้องเป็นไฟล์ภายใน (isPublic = false)
-- แม้แถวนั้นจะไม่มี cc_files / cc_customers อ้างถึงแล้ว (orphan) — migration 20261209100000 จับเฉพาะแถวที่ยังถูกอ้างถึง
--   * lib/control/graph.ts mediaUpload เก็บ name = path เต็มของไฟล์ (มี "/") และ scripts/control-seed.mjs ก็เช่นกัน
--   * app/api/admin/media (รูปของหน้าเว็บสาธารณะ) เก็บ name = ชื่อไฟล์จากเบราว์เซอร์ (ไม่มี "/") และรับเฉพาะรูป jpeg/png/webp/gif
--   → แถวที่ name มี "/" หรือไม่ใช่รูป 4 ชนิดนั้น = ไฟล์ของระบบควบคุมบริษัท (Root path / path ย่อยว่างทำให้ name ไม่มี "/" ได้ จึงตรวจ mime ด้วย)
UPDATE "media" SET "isPublic" = false
WHERE "isPublic"
  AND (position('/' in "name") > 0
       OR "mime" NOT IN ('image/jpeg', 'image/png', 'image/webp', 'image/gif'));
