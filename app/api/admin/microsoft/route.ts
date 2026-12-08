import { NextResponse } from "next/server";
import { getAdminWith } from "@/lib/admin-auth";
import { seal } from "@/lib/secret-box";
import { GraphError, clearTokenCache } from "@/lib/microsoft/graph";
import { verify } from "@/lib/microsoft/sharepoint";
import { missingLocation, parseMicrosoftForm } from "@/lib/microsoft/form";
import {
  credentialsOf,
  getMicrosoftRow,
  microsoftToApi,
  updateMicrosoftRow,
} from "@/lib/microsoft/settings";

// การเชื่อมต่อ Microsoft 365 / SharePoint (หน้า /ab-admin/settings/microsoft)
// ดู: สิทธิ์ "ตั้งค่าบริษัท > ดู" · บันทึก: "ตั้งค่าบริษัท > แก้ไข"

export async function GET() {
  if (!(await getAdminWith("company", "view")))
    return NextResponse.json({ message: "ไม่มีสิทธิ์ดูการตั้งค่านี้" }, { status: 403 });
  return NextResponse.json(microsoftToApi(await getMicrosoftRow()));
}

export async function PUT(req: Request) {
  const user = await getAdminWith("company", "edit");
  if (!user) return NextResponse.json({ message: "ไม่มีสิทธิ์แก้ไขการตั้งค่านี้" }, { status: 403 });
  const bad = (message: string) => NextResponse.json({ message }, { status: 400 });

  const { form, error } = parseMicrosoftForm(await req.json().catch(() => null));
  if (!form) return bad(error ?? "ข้อมูลไม่ถูกต้อง");

  const current = await getMicrosoftRow();
  form.folderPath = current.folderPath; // Root path ตั้งที่แท็บ "ตั้งค่าการจัดเก็บข้อมูล" (/api/admin/microsoft/storage)
  const secretChanged = Boolean(form.clientSecret) || form.clearSecret;
  const secretEnc = form.clientSecret ? seal(form.clientSecret) : form.clearSecret ? "" : current.clientSecretEnc;
  const secretHint = form.clientSecret ? form.clientSecret.slice(-4) : form.clearSecret ? "" : current.clientSecretHint;
  // ที่เก็บไฟล์เปลี่ยน (ไซต์ / ชนิด / เจ้าของ OneDrive) = ต้องเลือกคลังเอกสารใหม่
  const siteChanged =
    form.siteUrl !== current.siteUrl || form.storage !== current.storage || form.oneDriveUser !== current.oneDriveUser;

  const data = {
    enabled: form.enabled,
    tenantId: form.tenantId,
    clientId: form.clientId,
    clientSecretEnc: secretEnc,
    clientSecretHint: secretHint,
    secretExpiresAt: form.secretExpiresAt,
    storage: form.storage,
    oneDriveUser: form.oneDriveUser,
    siteUrl: form.siteUrl,
    updatedBy: user.name || user.email,
    siteId: siteChanged ? "" : current.siteId,
    siteName: siteChanged ? "" : current.siteName,
    driveId: siteChanged && !form.driveId ? "" : form.driveId,
    driveName: siteChanged || form.driveId !== current.driveId ? "" : current.driveName,
  };

  if (form.enabled) {
    // เปิดใช้งานได้เมื่อเชื่อมต่อได้จริงเท่านั้น
    const missing = missingLocation(form);
    if (!form.tenantId || !form.clientId || missing)
      return bad(`กรอก Tenant ID, Client ID และ${missing || "ข้อมูลที่เก็บไฟล์"}ให้ครบก่อนเปิดใช้งาน`);
    const creds = credentialsOf({ ...current, tenantId: form.tenantId, clientId: form.clientId, clientSecretEnc: secretEnc });
    if (!creds) return bad("กรอก Client secret ก่อนเปิดใช้งาน");
    if (form.storage === "sharepoint" && !form.driveId) return bad("กดทดสอบการเชื่อมต่อ แล้วเลือกคลังเอกสารก่อนเปิดใช้งาน");
    if (secretChanged) clearTokenCache();
    try {
      const r = await verify(creds, form);
      // OneDrive: คลังเอกสารมีอันเดียว ได้ id จากการตรวจ
      Object.assign(data, { siteId: r.site.id, siteName: r.site.displayName, driveId: r.drive?.id ?? data.driveId, driveName: r.drive?.name ?? "" });
    } catch (e) {
      const message = e instanceof GraphError ? e.message : "ตรวจการเชื่อมต่อไม่สำเร็จ";
      await updateMicrosoftRow({ lastTestAt: new Date(), lastTestOk: false, lastTestMessage: message });
      return bad(`ยังบันทึกไม่ได้: ${message}`);
    }
  }

  const saved = await updateMicrosoftRow({
    ...data,
    ...(form.enabled ? { lastTestAt: new Date(), lastTestOk: true, lastTestMessage: "เชื่อมต่อสำเร็จ" } : {}),
  });
  return NextResponse.json(microsoftToApi(saved));
}
