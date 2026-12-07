import Link from "next/link";
import { NAV } from "@/components/control/AppRail";

// หน้าชั่วคราวระหว่างย้ายระบบ (เฟส 1) — เฟส 3 จะแทนด้วยหน้าภาพรวมจริง
export default function OverviewPlaceholder() {
  return (
    <div className="card" style={{ padding: 24 }}>
      <h2 style={{ marginTop: 0 }}>ระบบควบคุมบริษัท — กำลังย้ายระบบ</h2>
      <p className="muted">ฐานข้อมูลและโครงหน้าพร้อมแล้ว หน้าต่าง ๆ จะเปิดใช้ได้ตามลำดับเฟส (ดู docs/control-company/PLAN.md)</p>
      <ul>
        {NAV.map((n) => (
          <li key={n.href}>
            <Link href={n.href}>{n.label}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
