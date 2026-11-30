"use client";

import { useState } from "react";

// รูปในหน้ารายละเอียดผลงาน: แถบเลื่อนเทียบก่อน–หลัง + รูปย่อให้เลือก (เหมือนต้นแบบ)
const c = { "data-astro-cid-53auzzrf": "" };

type Texts = { before: string; after: string; compare: string; drag: string; selectPhoto: string };

export default function CaseMedia({
  title,
  beforeUrl,
  afterUrl,
  photos,
  t,
}: {
  title: string;
  beforeUrl: string;
  afterUrl: string;
  photos: { src: string; caption: string }[];
  t: Texts;
}) {
  const hasCompare = Boolean(beforeUrl && afterUrl);
  const [mode, setMode] = useState<"compare" | number>(hasCompare ? "compare" : 0);
  const [split, setSplit] = useState(50);
  if (!hasCompare && !photos.length) return null;

  const label = (i: number) => photos[i].caption || t.selectPhoto.replace("{n}", String(i + 1));
  const count =
    mode === "compare"
      ? t.drag
      : photos[mode].caption
        ? `${photos[mode].caption} · ${mode + 1} / ${photos.length}`
        : `${mode + 1} / ${photos.length}`;
  const range = (cls: string) => (
    <input
      className={cls}
      type="range"
      min={0}
      max={100}
      value={split}
      aria-label={t.drag}
      onChange={(e) => setSplit(Number(e.target.value))}
      {...c}
    />
  );

  return (
    <div className="case-photo-section" {...c}>
      <div className="case-media-stage" {...c}>
        {hasCompare && (
          <div data-media-panel="" className="comparison-panel" hidden={mode !== "compare"} {...c}>
            <div className="case-comparison" style={{ "--split": `${split}%` } as React.CSSProperties} {...c}>
              {/* eslint-disable-next-line @next/next/no-img-element -- รูปจากหลังบ้าน */}
              <img src={beforeUrl} alt={t.before} {...c} />
              <div className="case-after" {...c}>
                {/* eslint-disable-next-line @next/next/no-img-element -- รูปจากหลังบ้าน */}
                <img src={afterUrl} alt={t.after} {...c} />
              </div>
              <span className="before-label" {...c}>
                {t.before}
              </span>
              <span className="after-label" {...c}>
                {t.after}
              </span>
              <div className="case-divider" {...c}>
                <span {...c}>↔</span>
              </div>
              {range("case-overlay-range")}
            </div>
            <label className="slider-label" {...c}>
              {t.drag}
              {range("case-range")}
            </label>
          </div>
        )}
        {photos.length > 0 && (
          <div data-media-panel="" className="case-main-photo" hidden={mode === "compare"} {...c}>
            {/* eslint-disable-next-line @next/next/no-img-element -- รูปจากหลังบ้าน */}
            <img
              id="case-main-image"
              src={photos[mode === "compare" ? 0 : mode].src}
              alt={mode === "compare" ? title : photos[mode].caption || title}
              {...c}
            />
          </div>
        )}
      </div>
      {(photos.length > 1 || (hasCompare && photos.length > 0)) && (
        <div className="case-thumbnails" {...c}>
          {hasCompare && (
            <button type="button" data-media-kind="compare" aria-pressed={mode === "compare"} onClick={() => setMode("compare")} {...c}>
              <span {...c}>↔</span>
              <span {...c}>{t.compare}</span>
            </button>
          )}
          {photos.map((p, i) => (
            <button
              key={i}
              type="button"
              data-media-kind="photo"
              data-photo-index={i}
              aria-pressed={mode === i}
              aria-label={label(i)}
              onClick={() => setMode(i)}
              {...c}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- รูปย่อ */}
              <img src={p.src} alt="" {...c} />
              {hasCompare && p.caption && <span {...c}>{p.caption}</span>}
            </button>
          ))}
        </div>
      )}
      <p id="case-photo-count" className="photo-count" aria-live="polite" {...c}>
        {count}
      </p>
    </div>
  );
}
