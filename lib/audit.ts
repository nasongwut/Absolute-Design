import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { clientIpFrom } from "@/lib/request-ip";

// บันทึกเหตุการณ์ด้านความปลอดภัยลงตาราง admin_audit_logs (เพิ่มอย่างเดียว)
// ห้ามส่งรหัสผ่าน / token / secret ใน detail

export type AuditActor = { id: string; email: string } | null;

export async function audit(action: string, opts: { actor?: AuditActor; target?: string; detail?: Record<string, unknown> } = {}) {
  let ip = "";
  let userAgent = "";
  try {
    const h = await headers();
    ip = clientIpFrom(h);
    userAgent = (h.get("user-agent") ?? "").slice(0, 300);
  } catch {
    // นอก request (เช่น script) — ไม่มี header
  }
  try {
    await prisma.adminAuditLog.create({
      data: {
        action: action.slice(0, 64),
        actorId: opts.actor?.id ?? null,
        actorEmail: (opts.actor?.email ?? "").slice(0, 200),
        target: (opts.target ?? "").slice(0, 200),
        ip,
        userAgent,
        detail: (opts.detail ?? {}) as object,
      },
    });
  } catch (e) {
    // บันทึกไม่ได้ต้องไม่ทำให้งานหลักล้ม แต่ต้องเห็นใน log ของเซิร์ฟเวอร์
    console.error("[audit] write failed", action, (e as Error).message);
  }
}

/** ชื่อฟิลด์ที่ส่งมาในคำขอ (สำหรับ detail ของ *.update — เก็บแค่ชื่อ ไม่เก็บค่า) */
export function fieldsOf(body: unknown): string[] {
  if (!body || typeof body !== "object") return [];
  return Object.keys(body as object)
    .slice(0, 40)
    .map((k) => k.slice(0, 40));
}
