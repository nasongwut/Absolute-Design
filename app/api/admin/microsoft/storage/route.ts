import { NextResponse } from "next/server";
import { getAdminWith } from "@/lib/admin-auth";
import { audit } from "@/lib/audit";
import { GraphError } from "@/lib/microsoft/graph";
import { getFolder } from "@/lib/microsoft/sharepoint";
import { credentialsOf, getMicrosoftRow, getStorageSettings, updateMicrosoftRow } from "@/lib/microsoft/settings";
import { parseStorageInput } from "@/lib/microsoft/storage-paths";

// ตั้งค่าการจัดเก็บข้อมูล (หน้า /ab-admin/settings/storage): Root path + path ย่อยของเอกสารแต่ละประเภท
// ดู: "ตั้งค่าบริษัท > ดู" · บันทึก: "ตั้งค่าบริษัท > แก้ไข"

async function payload() {
  const row = await getMicrosoftRow();
  return {
    ...(await getStorageSettings()),
    connected: row.enabled && Boolean(row.driveId),
    place: row.storage === "onedrive" ? "OneDrive" : "SharePoint",
    location: [row.siteName, row.driveName].filter(Boolean).join(" › "),
  };
}

export async function GET() {
  if (!(await getAdminWith("company", "view")))
    return NextResponse.json({ message: "ไม่มีสิทธิ์ดูการตั้งค่านี้" }, { status: 403 });
  return NextResponse.json(await payload());
}

export async function PUT(req: Request) {
  const user = await getAdminWith("company", "edit");
  if (!user) return NextResponse.json({ message: "ไม่มีสิทธิ์แก้ไขการตั้งค่านี้" }, { status: 403 });
  const parsed = parseStorageInput(await req.json().catch(() => null));
  if ("error" in parsed) return NextResponse.json({ message: parsed.error }, { status: 400 });

  // เชื่อมต่ออยู่ → Root path ต้องมีอยู่จริงในคลังเอกสาร (path ย่อยระบบสร้างให้เองตอนอัปโหลด)
  const row = await getMicrosoftRow();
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
    actor: { id: user.id, email: user.email },
    target: "microsoft_integration",
    detail: { root: { from: row.folderPath, to: parsed.root } },
  });
  return NextResponse.json(await payload());
}
