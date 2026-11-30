// ตารางรูปพื้นหลังจาง ๆ ของหน้าผลงาน (5 คอลัมน์ × 4 แถว แล้วคอลัมน์ที่ 6 ตามต้นแบบ)
const w = { "data-astro-cid-bjwjxnd6": "" };

export default function WorkCollage({ images }: { images: string[] }) {
  const items = images.filter(Boolean).slice(0, 24);
  if (!items.length) return null;
  return (
    <div className="work-cover-collage" aria-hidden="true" {...w}>
      {items.map((src, i) => (
        // eslint-disable-next-line @next/next/no-img-element -- ภาพตกแต่ง
        <img
          key={i}
          src={src}
          alt=""
          style={i < 20 ? { gridColumn: (i % 5) + 1, gridRow: Math.floor(i / 5) + 1 } : { gridColumn: 6, gridRow: i - 19 }}
          {...w}
        />
      ))}
    </div>
  );
}
