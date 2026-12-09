import { controlApiDenied, canControl } from "@/lib/control/session";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/control/db";
import { getSiteAndDrive, listFiles, storagePath, uploadSmallFile, userFolder, type DriveItem } from "@/lib/control/graph";
import { checkUpload } from "@/lib/control/file-types";
import { errorJson } from "@/lib/control/errors";

async function saveMeta(item: DriveItem, driveId: string) {
  const data = {
    driveId,
    name: item.name,
    mimeType: item.file?.mimeType ?? null,
    size: item.size != null ? BigInt(item.size) : null,
    webUrl: item.webUrl ?? null,
    spModifiedAt: item.lastModifiedDateTime ? new Date(item.lastModifiedDateTime) : null,
  };
  return prisma.file.upsert({
    where: { driveItemId: item.id },
    create: { driveItemId: item.id, ...data },
    update: data,
  });
}

// GET /api/control-company/files?folder=2026  → รายการไฟล์ใน <Root path>/2026 จาก SharePoint
// folder ถูกจำกัดให้อยู่ใต้ Root path เสมอ (ไม่ตั้ง Root path = ปฏิเสธ)
// sync metadata ลง DB (cc_files) เฉพาะผู้มีสิทธิ์ "แก้ไข" — ผู้มีสิทธิ์ดูอย่างเดียวอ่านอย่างเดียว ไม่เขียนฐานข้อมูล
export async function GET(req: NextRequest) {
  const denied = await controlApiDenied("view");
  if (denied) return denied;
  try {
    const folder = userFolder(req.nextUrl.searchParams.get("folder") ?? "");
    const { driveId } = await getSiteAndDrive();
    const items = await listFiles(folder);
    const files = items.filter((i) => i.file); // ข้ามโฟลเดอร์

    if (await canControl("edit")) await Promise.all(files.map((f) => saveMeta(f, driveId)));

    return Response.json({
      folder,
      count: files.length,
      files: files.map((f) => ({ id: f.id, name: f.name, size: f.size, webUrl: f.webUrl })),
    });
  } catch (e) {
    return errorJson("files.list", e);
  }
}

// POST /api/control-company/files  (multipart/form-data: file, folder?) → อัปโหลดไฟล์ขึ้น SharePoint
// - folder (ถ้ามี) = โฟลเดอร์ย่อยภายใต้ path "ไฟล์แนบทั่วไป" เท่านั้น
// - รับเฉพาะชนิดไฟล์ที่อนุญาต + ตรวจ magic bytes · ชื่อซ้ำไม่เขียนทับ (SharePoint ตั้งชื่อใหม่ให้)
export async function POST(req: NextRequest) {
  const denied = await controlApiDenied("create");
  if (denied) return denied;
  try {
    const form = await req.formData();
    const file = form.get("file");
    const rawFolder = form.get("folder");
    if (!(file instanceof File)) {
      return Response.json({ error: "ต้องแนบไฟล์ในฟิลด์ 'file'" }, { status: 400 });
    }
    if (file.size > 4 * 1024 * 1024) {
      return Response.json({ error: "ไฟล์เกิน 4MB (ต้องใช้ upload session)" }, { status: 413 });
    }
    const body = await file.arrayBuffer();
    const checked = checkUpload(file.name, body);
    if (!checked.ok) return Response.json({ error: checked.error }, { status: 400 });

    const sub = typeof rawFolder === "string" ? userFolder(rawFolder) : "";
    const folder = [await storagePath("uploads"), sub].filter(Boolean).join("/") || "/"; // "/" = Root path

    const { driveId } = await getSiteAndDrive();
    const item = await uploadSmallFile(checked.name, body, folder, { conflict: "rename", contentType: checked.mime });
    const saved = await saveMeta(item, driveId);
    return Response.json({ id: saved.id, driveItemId: item.id, name: item.name }, { status: 201 });
  } catch (e) {
    return errorJson("files.upload", e);
  }
}
