import { prisma } from "@/lib/prisma";
import { needsReseal, open, seal } from "@/lib/secret-box";
import type { MicrosoftIntegration } from "@/generated/prisma/client";
import type { MsCredentials } from "@/lib/microsoft/graph";
import { listChildren } from "@/lib/microsoft/sharepoint";
import { readStorage } from "@/lib/microsoft/storage-paths";

// การตั้งค่า Microsoft 365 / SharePoint มีแถวเดียว (id = 1) ในตาราง microsoft_integration

const ID = 1;

/** AAD ของ client secret ที่เข้ารหัส (ต้องใช้ค่าเดียวกันทั้ง seal และ open) */
export const MS_SECRET_AAD = "microsoft.clientSecret";

/** เข้ารหัส client secret สำหรับเก็บในฐานข้อมูล */
export const sealClientSecret = (plain: string) => seal(plain, MS_SECRET_AAD);

const openClientSecret = (sealed: string) => (sealed ? open(sealed, MS_SECRET_AAD) : null);

/**
 * ค่าเก่าเข้ารหัสแบบ v1 (กุญแจจาก DATABASE_URL) และตอนนี้ตั้ง SECRET_BOX_KEY แล้ว
 * หรือค่า v2 ที่อ่านได้ด้วย SECRET_BOX_KEY_PREVIOUS เท่านั้น (ระหว่างเปลี่ยนกุญแจ)
 * → เข้ารหัสใหม่ด้วยกุญแจปัจจุบันแล้วบันทึก (best effort: ล้มเหลวก็ใช้ค่าเดิมต่อ)
 */
async function resealIfLegacy(row: MicrosoftIntegration): Promise<MicrosoftIntegration> {
  try {
    if (!row.clientSecretEnc || !needsReseal(row.clientSecretEnc, MS_SECRET_AAD)) return row;
    const plain = open(row.clientSecretEnc, MS_SECRET_AAD);
    if (plain === null) return row; // อ่านไม่ได้ (รหัสผ่านฐานข้อมูลเปลี่ยน) — ให้ผู้ดูแลกรอกใหม่
    const next = sealClientSecret(plain);
    // เขียนเฉพาะเมื่อค่ายังเป็นค่าเดิม (กันทับ secret ใหม่ที่เพิ่งบันทึกพร้อมกัน)
    const r = await prisma.microsoftIntegration.updateMany({
      where: { id: ID, clientSecretEnc: row.clientSecretEnc },
      data: { clientSecretEnc: next },
    });
    if (r.count === 1) {
      console.info("[secret-box] re-sealed Microsoft client secret with the current SECRET_BOX_KEY (v2)");
      return { ...row, clientSecretEnc: next };
    }
  } catch (e) {
    console.warn("[secret-box] re-seal of Microsoft client secret failed:", (e as Error).message);
  }
  return row;
}

export const getMicrosoftRow = async () =>
  resealIfLegacy(await prisma.microsoftIntegration.upsert({ where: { id: ID }, update: {}, create: { id: ID } }));

export const updateMicrosoftRow = (data: Parameters<typeof prisma.microsoftIntegration.update>[0]["data"]) =>
  prisma.microsoftIntegration.update({ where: { id: ID }, data });

/** none = ยังไม่ได้กรอก, ok = ใช้ได้, unreadable = ถอดรหัสไม่ได้ (SECRET_BOX_KEY / รหัสผ่านฐานข้อมูลเปลี่ยน) ต้องกรอกใหม่ */
export function secretState(row: MicrosoftIntegration): "none" | "ok" | "unreadable" {
  if (!row.clientSecretEnc) return "none";
  return openClientSecret(row.clientSecretEnc) === null ? "unreadable" : "ok";
}

export function credentialsOf(row: MicrosoftIntegration, newSecret = ""): MsCredentials | null {
  const clientSecret = newSecret || openClientSecret(row.clientSecretEnc) || "";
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
