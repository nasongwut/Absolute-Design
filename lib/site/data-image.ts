// รูปแบบเก่าที่เก็บเป็น data URL ในฐานข้อมูล → ส่งเป็นไฟล์รูปผ่าน /media/<ชนิด>/<id>
// (หน้าเว็บไม่ต้องฝังรูปทั้งก้อนใน HTML) ?v=<updatedAt> ทำให้แคชได้ยาวและได้รูปใหม่เมื่อแก้ไข
const DATA_URL = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/;

export const isId = (id: string) => /^[a-z0-9]{10,40}$/i.test(id);

export function dataImageResponse(url: string | undefined | null) {
  const m = url?.match(DATA_URL);
  if (!m) return new Response("Not found", { status: 404 });
  const bytes = Buffer.from(m[2], "base64");
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": m[1],
      "Content-Length": String(bytes.length),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}

// URL รูปสำหรับหน้าเว็บ: data URL → /media/<kind>/<id>?v=..., อย่างอื่นใช้ตามเดิม
export const publicImage = (kind: "product" | "service" | "content", id: string, url: string, updatedAt: string | Date) =>
  url.startsWith("data:") ? `/media/${kind}/${id}?v=${new Date(updatedAt).getTime()}` : url;
