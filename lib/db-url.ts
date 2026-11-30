// ปรับ connection string ก่อนส่งให้ไลบรารี pg (ไม่มี import อื่น ใช้ได้ทั้งแอปและ prisma/seed.ts)
// pg รุ่นปัจจุบันถือว่า sslmode=require / verify-ca คือ verify-full อยู่แล้ว และเตือนทุกครั้งที่ต่อฐานข้อมูล
// จึงเขียนเป็น verify-full ให้ตรงกับการทำงานจริง (ตรวจใบรับรองเต็มรูปแบบ ปลอดภัยเท่าเดิม) คำเตือนจะหายไป
export function pgConnectionString(url: string | undefined): string | undefined {
  if (!url) return url;
  return url.replace(/([?&]sslmode=)(require|verify-ca)(?=&|$)/i, "$1verify-full");
}
