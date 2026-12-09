import { NextResponse } from "next/server";
import { getAdminWith } from "@/lib/admin-auth";
import { adminApi, actorOf } from "@/lib/admin-api";
import { audit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { isEnquiryStatus } from "@/lib/enquiries";

const bad = (message: string, status = 400) => NextResponse.json({ message }, { status });
type Ctx = { params: Promise<{ id: string }> };

// body: { status?: EnquiryStatus, comment?: string (ลงในประวัติ), note?: string (บันทึกภายในของข้อความนี้) }
// การเปลี่ยนสถานะ/เพิ่มความเห็น จะบันทึกลงประวัติพร้อมชื่อผู้ดูแล
export async function PATCH(req: Request, { params }: Ctx) {
  const admin = await getAdminWith("enquiries", "edit");
  if (!admin) return bad("ไม่มีสิทธิ์แก้ไขข้อความติดต่อ", 403);
  const { id } = await params;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("ข้อมูลไม่ถูกต้อง");

  const status = body.status;
  if (status !== undefined && !isEnquiryStatus(status)) return bad("สถานะไม่ถูกต้อง");
  const comment = typeof body.comment === "string" ? body.comment.trim().slice(0, 1000) : "";
  const note = typeof body.note === "string" ? body.note.slice(0, 4000) : undefined;

  const current = await prisma.enquiry.findUnique({ where: { id }, select: { status: true } });
  if (!current) return bad("ไม่พบข้อความ", 404);

  const changed = status !== undefined && status !== current.status;
  const event =
    changed || comment
      ? await prisma.enquiryEvent.create({
          data: { enquiryId: id, status: changed ? status : current.status, note: comment, byName: admin.name },
        })
      : null;
  const row = await prisma.enquiry.update({
    where: { id },
    data: { ...(changed ? { status } : {}), ...(note !== undefined ? { note } : {}), ...(event ? { updatedAt: new Date() } : {}) },
    select: { status: true, note: true, updatedAt: true },
  });
  return NextResponse.json({
    ok: true,
    status: row.status,
    note: row.note,
    updatedAt: row.updatedAt.toISOString(),
    event: event && { id: event.id, status: event.status, note: event.note, byName: event.byName, createdAt: event.createdAt.toISOString() },
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const g = await adminApi("enquiries", "delete");
  if (g.denied) return g.denied;
  const { id } = await params;
  const r = await prisma.enquiry.deleteMany({ where: { id } });
  if (r.count === 0) return bad("ไม่พบข้อความ", 404);
  await audit("enquiry.delete", { actor: actorOf(g.admin), target: id });
  return NextResponse.json({ ok: true });
}
