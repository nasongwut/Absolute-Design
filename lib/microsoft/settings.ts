import { prisma } from "@/lib/prisma";
import { open } from "@/lib/secret-box";
import type { MicrosoftIntegration } from "@/generated/prisma/client";
import type { MsCredentials } from "@/lib/microsoft/graph";
import { listChildren } from "@/lib/microsoft/sharepoint";
import { readStorage } from "@/lib/microsoft/storage-paths";

// การตั้งค่า Microsoft 365 / SharePoint มีแถวเดียว (id = 1) ในตาราง microsoft_integration

const ID = 1;

export const getMicrosoftRow = () =>
  prisma.microsoftIntegration.upsert({ where: { id: ID }, update: {}, create: { id: ID } });

export const updateMicrosoftRow = (data: Parameters<typeof prisma.microsoftIntegration.update>[0]["data"]) =>
  prisma.microsoftIntegration.update({ where: { id: ID }, data });

/** none = ยังไม่ได้กรอก, ok = ใช้ได้, unreadable = ถอดรหัสไม่ได้ (รหัสผ่านฐานข้อมูลเปลี่ยน) ต้องกรอกใหม่ */
export function secretState(row: MicrosoftIntegration): "none" | "ok" | "unreadable" {
  if (!row.clientSecretEnc) return "none";
  return open(row.clientSecretEnc) === null ? "unreadable" : "ok";
}

export function credentialsOf(row: MicrosoftIntegration, newSecret = ""): MsCredentials | null {
  const clientSecret = newSecret || open(row.clientSecretEnc) || "";
  if (!row.tenantId || !row.clientId || !clientSecret) return null;
  return { tenantId: row.tenantId, clientId: row.clientId, clientSecret };
}

const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");

/** ข้อมูลที่ส่งให้หน้าหลังบ้าน (ไม่มี secret) */
export function microsoftToApi(row: MicrosoftIntegration) {
  return {
    enabled: row.enabled,
    tenantId: row.tenantId,
    clientId: row.clientId,
    secret: secretState(row),
    secretHint: row.clientSecretHint,
    secretExpiresAt: day(row.secretExpiresAt),
    storage: row.storage === "onedrive" ? ("onedrive" as const) : ("sharepoint" as const),
    oneDriveUser: row.oneDriveUser,
    siteUrl: row.siteUrl,
    siteId: row.siteId,
    siteName: row.siteName,
    driveId: row.driveId,
    driveName: row.driveName,
    folderPath: row.folderPath,
    lastTestAt: row.lastTestAt?.toISOString() ?? "",
    lastTestOk: row.lastTestOk,
    lastTestMessage: row.lastTestMessage,
    updatedBy: row.updatedBy,
    updatedAt: row.updatedAt.toISOString(),
  };
}
export type MicrosoftApi = ReturnType<typeof microsoftToApi>;

/**
 * ใช้ในส่วนอื่นของระบบ เช่น
 *   const sp = await getSharePoint();
 *   if (sp) const files = await sp.list("ใบเสนอราคา");
 * null = ยังไม่เปิดใช้งานหรือตั้งค่าไม่ครบ
 */
export async function getSharePoint() {
  const row = await getMicrosoftRow();
  const creds = credentialsOf(row);
  if (!row.enabled || !creds || !row.driveId) return null;
  const base = row.folderPath;
  return {
    credentials: creds,
    siteId: row.siteId,
    driveId: row.driveId,
    folderPath: base,
    /** ชื่อที่เก็บไฟล์สำหรับแสดงผู้ใช้ */
    label: row.storage === "onedrive" ? "OneDrive" : "SharePoint",
    /** รายการในโฟลเดอร์หลัก หรือโฟลเดอร์ย่อย (path ต่อจากโฟลเดอร์หลัก) */
    list: (sub = "") => listChildren(creds, row.driveId, [base, sub].filter(Boolean).join("/")),
  };
}

/** ตั้งค่าการจัดเก็บข้อมูล: Root path + path ย่อยของเอกสารแต่ละประเภท (ใช้ได้แม้ยังไม่เชื่อมต่อ) */
export async function getStorageSettings() {
  const row = await getMicrosoftRow();
  return { root: row.folderPath, ...readStorage(row.storagePaths) };
}
