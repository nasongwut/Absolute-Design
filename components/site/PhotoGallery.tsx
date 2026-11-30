"use client";

import { useState } from "react";

// แกลเลอรีรูปในการ์ดบริการ: กดรูปใหญ่ = รูปถัดไป, กดรูปย่อ = เลือกรูป (เหมือนต้นแบบ)
const g = { "data-astro-cid-7ms2pdnd": "" };

export default function PhotoGallery({ photos, nextLabel }: { photos: { src: string; caption: string }[]; nextLabel: string }) {
  const [active, setActive] = useState(0);
  const items = photos.filter((p) => p.src);
  if (!items.length) return null;
  const current = items[Math.min(active, items.length - 1)];
  const many = items.length > 1;
  return (
    <div className="work-photo-gallery" {...g}>
      <button
        className="gallery-main"
        type="button"
        aria-label={nextLabel}
        disabled={!many}
        onClick={() => setActive((i) => (i + 1) % items.length)}
        {...g}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- รูปจากหลังบ้าน ขนาดต่าง ๆ กัน */}
        <img src={current.src} alt={current.caption} loading="lazy" {...g} />
      </button>
      <p className="gallery-caption" aria-live="polite" hidden {...g}>
        {current.caption}
      </p>
      {many && (
        <div className="gallery-thumbs" {...g}>
          {items.map((p, i) => (
            <button
              key={i}
              type="button"
              data-gallery-index={i}
              data-gallery-caption={p.caption}
              aria-pressed={i === active}
              aria-label={p.caption || String(i + 1)}
              onClick={() => setActive(i)}
              {...g}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- รูปย่อ */}
              <img src={p.src} alt="" loading="lazy" {...g} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
