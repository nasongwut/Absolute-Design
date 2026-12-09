import { NextResponse } from "next/server";
import { actorOf, adminApi } from "@/lib/admin-api";
import { audit } from "@/lib/audit";
import { GraphError } from "@/lib/microsoft/graph";
import { getFolder } from "@/lib/microsoft/sharepoint";
import { credentialsOf, getMicrosoftRow, getStorageSettings, updateMicrosoftRow } from "@/lib/microsoft/settings";
import { parseStorageInput, rootPathError } from "@/lib/microsoft/storage-paths";

// ตั้งค่าการจัดเก็บข้อมูล (หน้า /ab-admin/settings/storage): Root path + path ย่อยของเอกสารแต่ละประเภท
// ดู: "ตั้งค่าบริษัท > ดู" · บันทึก: "ตั้งค่าบริษัท > แก้ไข"

async function payload() {
  const row = await getMicrosoftRow();
  return {
    ...(await getStorageSettings()),
    connected: row.enabled && Boolean(row.driveId),
    rootRequired: row.enabled, // เปิดใช้งาน SharePoint / OneDrive อยู่ → Root path ห้ามว่าง
    place: row.storage === "onedrive" ? "OneDrive" : "SharePoint",
    location: [row.siteName, row.driveName].filter(Boolean).join(" › "),
  };
}

export async function GET() {
  const g = await adminApi("company", "view"); // ไม่ได้ล็อกอิน = 401 · ไม่มีสิทธิ์ = 403
  if (g.denied) return g.denied;
  return NextResponse.json(await payload());
}

export async function PUT(req: Request) {
  const g = await adminApi("company", "edit");
  if (g.denied) return g.denied;
  const user = g.admin;
  const parsed = parseStorageInput(await req.json().catch(() => null));
  if ("error" in parsed) return NextResponse.json({ message: parsed.error }, { status: 400 });

  // เชื่อมต่ออยู่ → Root path ต้องมีอยู่จริงในคลังเอกสาร (path ย่อยระบบสร้างให้เองตอนอัปโหลด)
  const row = await getMicrosoftRow();
  const rootErr = rootPathError(parsed.root, row.enabled);
  if (rootErr) return NextResponse.json({ message: rootErr }, { status: 400 });
  const creds = credentialsOf(row);
  if (row.enabled && creds && row.driveId && parsed.root !== row.folderPath) {
    try {
      await getFolder(creds, row.driveId, parsed.root);
    } catch (e) {
      return NextResponse.json({ message: e instanceof GraphError ? e.message : "ตรวจ Root path ไม่สำเร็จ" }, { status: 400 });
    }
  }
  await updateMicrosoftRow({ folderPath: parsed.root, storagePaths: parsed.settings, updatedBy: user.name || user.email });
  await audit("microsoft.storage_paths.save", {
    actor: actorOf(user),
    target: "microsoft_integration",
    detail: { root: { from: row.folderPath, to: parsed.root } },
  });
  return NextResponse.json(await payload());
}
