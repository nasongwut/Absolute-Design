"use client";
import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

export default function Modal({
  open, onClose, title, width = 760, children, footer,
}: {
  open: boolean; onClose: () => void; title: string; width?: number; children: React.ReactNode; footer?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open, onClose]);

  // true เฉพาะฝั่ง browser (portal ต้องมี document.body)
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);
  if (!open || !mounted) return null;
  // portal ไปที่ body: กันปัญหา form ซ้อน form และ z-index
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} style={{ width }}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="modal-x" onClick={onClose} aria-label="ปิด">×</button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
