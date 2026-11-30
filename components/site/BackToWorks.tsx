"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

// ลิงก์กลับไปหน้าผลงาน โดยคงหมวด/หน้าที่เปิดค้างไว้ (?category=&page=)
export default function BackToWorks({ base, className, children }: { base: string; className: string; children: React.ReactNode }) {
  const [hrefWithState, setHref] = useState(base);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const cat = q.get("category");
    const page = Number(q.get("page"));
    if (cat === "control" || cat === "repair")
      // eslint-disable-next-line react-hooks/set-state-in-effect -- อ่านจาก URL ได้เฉพาะฝั่งเบราว์เซอร์
      setHref(`${base}?category=${cat}&page=${Number.isInteger(page) && page > 0 ? page : 1}`);
  }, [base]);
  return (
    <Link className={className} href={hrefWithState} data-astro-cid-53auzzrf="">
      {children}
    </Link>
  );
}
