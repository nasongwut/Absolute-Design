import { NextResponse } from "next/server";
import { adminApi } from "@/lib/admin-api";
import { prisma } from "@/lib/prisma";
import type { Enquiry } from "@/lib/enquiries";

export async function GET() {
  const g = await adminApi("enquiries", "view"); // ไม่ได้ล็อกอิน = 401 · ไม่มีสิทธิ์ = 403
  if (g.denied) return g.denied;
  const rows = await prisma.enquiry.findMany({
    orderBy: { createdAt: "desc" },
    take: 500,
    include: {
      files: { select: { id: true, name: true, mime: true, size: true } },
      events: { orderBy: { createdAt: "desc" }, take: 50 },
    },
  });
  const list: Enquiry[] = rows.map((e) => ({
    id: e.id,
    name: e.name,
    phone: e.phone,
    topic: e.topic,
    message: e.message,
    locale: e.locale,
    status: e.status,
    note: e.note,
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
    files: e.files,
    events: e.events.map((v) => ({ id: v.id, status: v.status, note: v.note, byName: v.byName, createdAt: v.createdAt.toISOString() })),
  }));
  return NextResponse.json(list);
}
