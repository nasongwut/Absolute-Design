import { Prompt } from "next/font/google";

// ฟอนต์หลังบ้าน = ฟอนต์เดียวกับหน้าเว็บไซต์ (Prompt) ใช้ที่เดียวทั้งระบบ
export const adminFont = Prompt({
  subsets: ["thai", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
});
