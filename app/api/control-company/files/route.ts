import { controlApiDenied } from "@/lib/control/session";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/control/db";
import { getSiteAndDrive, listFiles, uploadSmallFile, type DriveItem } from "@/lib/control/graph";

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

// GET /api/files?folder=2026  → ดึงรายการไฟล์ใน {SHAREPOINT_ROOT_FOLDER}/2026 จาก SharePoint และ sync metadata ลง DB
export async function GET(req: NextRequest) {
  const denied = await controlApiDenied("view");
  if (denied) return denied;
  try {
    const folder = req.nextUrl.searchParams.get("folder") ?? "";
    const { driveId } = await getSiteAndDrive();
    const items = await listFiles(folder);
    const files = items.filter((i) => i.file); // ข้ามโฟลเดอร์

    await Promise.all(files.map((f) => saveMeta(f, driveId)));

    return Response.json({
      folder,
      count: files.length,
      files: files.map((f) => ({ id: f.id, name: f.name, size: f.size, webUrl: f.webUrl })),
    });
  } catch (e) {
    const msg = (e as Error).message;
    return Response.json({ error: msg }, { status: msg.startsWith("Invalid path") ? 400 : 500 });
  }
}

// POST /api/files  (multipart/form-data: file, folder?) → อัปโหลดไฟล์ขึ้น SharePoint
export async function POST(req: NextRequest) {
  const denied = await controlApiDenied("edit");
  if (denied) return denied;
  try {
    const form = await req.formData();
    const file = form.get("file");
    const folder = (form.get("folder") as string) || undefined; // ว่าง = path "ไฟล์แนบทั่วไป" ในตั้งค่าการจัดเก็บข้อมูล
    if (!(file instanceof File)) {
      return Response.json({ error: "ต้องแนบไฟล์ในฟิลด์ 'file'" }, { status: 400 });
    }
    if (file.size > 4 * 1024 * 1024) {
      return Response.json({ error: "ไฟล์เกิน 4MB (ต้องใช้ upload session)" }, { status: 413 });
    }
    const { driveId } = await getSiteAndDrive();
    const item = await uploadSmallFile(file.name, await file.arrayBuffer(), folder);
    const saved = await saveMeta(item, driveId);
    return Response.json({ id: saved.id, driveItemId: item.id, name: item.name }, { status: 201 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
