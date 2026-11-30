"use client";

import { useRef, type ReactNode } from "react";

const cid = { "data-astro-cid-dkh6vlrr": "" };

// ปุ่มเปิด QR (WhatsApp / WeChat) แสดงในหน้าต่าง <dialog> แบบต้นแบบ
export default function QrChannel(props: {
  name: string;
  icon: ReactNode;
  subtitle: string;
  addText: string;
  saveText: string;
  closeText: string;
  image: string;
  alt: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <div className="qr-channel" {...cid}>
      <button className="qr-open" type="button" onClick={() => dialog.current?.showModal()} {...cid}>
        <span className="qr-icon" aria-hidden="true" {...cid}>
          {props.icon}
        </span>
        <span {...cid}>
          <strong {...cid}>{props.name}</strong>
          <small {...cid}>{props.subtitle}</small>
        </span>
        <span aria-hidden="true" {...cid}>
          ▦
        </span>
      </button>
      <dialog
        ref={dialog}
        className="contact-qr-dialog"
        aria-label={`${props.name} QR`}
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        {...cid}
      >
        <button className="qr-close" type="button" aria-label={props.closeText} onClick={() => dialog.current?.close()} {...cid}>
          ×
        </button>
        <h2 {...cid}>{props.name}</h2>
        <p {...cid}>{props.addText}</p>
        {/* eslint-disable-next-line @next/next/no-img-element -- รูป QR แสดงขนาดจริงในหน้าต่าง */}
        <img src={props.image} alt={props.alt} loading="lazy" {...cid} />
        <a href={props.image} download {...cid}>
          {props.saveText}
        </a>
      </dialog>
    </div>
  );
}
