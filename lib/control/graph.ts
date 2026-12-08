import { prisma } from "@/lib/prisma";
import { getToken } from "@/lib/microsoft/graph";
import { getSharePoint, getStorageSettings } from "@/lib/microsoft/settings";

// แทน lib/graph.ts ของต้นทาง (MSAL + .env) — ฟังก์ชันชื่อเดิม แต่ใช้การเชื่อมต่อ SharePoint ที่เก็บในฐานข้อมูล
// (หลังบ้าน › ตั้งค่าระบบ › ตั้งค่า Key ต่างๆ / ตั้งค่าการจัดเก็บข้อมูล)
// ยังไม่เชื่อมต่อ SharePoint → ไฟล์ (เช่น โลโก้ลูกค้า) เก็บในตาราง media แทน id ขึ้นต้น "media_"

const GRAPH = "https://graph.microsoft.com/v1.0";
const MEDIA = "media_";

export type DriveItem = {
  id: string;
  name: string;
  size?: number;
  webUrl?: string;
  lastModifiedDateTime?: string;
  file?: { mimeType?: string };
  folder?: { childCount: number };
};

/** ตัด / หน้า-หลัง และกัน path traversal (..) */
function cleanPath(p = ""): string {
  const parts = p.replace(/\\/g, "/").split("/").map((x) => x.trim()).filter(Boolean);
  if (parts.some((x) => x === "." || x === "..")) throw new Error(`Invalid path: ${p}`);
  return parts.join("/");
}
const encodePath = (p: string) => p.split("/").map(encodeURIComponent).join("/");

async function sp() {
  return getSharePoint(); // null = ยังไม่เปิดใช้งาน / ตั้งค่าไม่ครบ
}
async function requireSp() {
  const s = await sp();
  if (!s) throw new Error("ยังไม่ได้เชื่อมต่อ SharePoint / OneDrive — ตั้งค่าที่หลังบ้าน › ตั้งค่าระบบ › ตั้งค่า Key ต่างๆ");
  return s;
}

export async function graphFetch(path: string, init: RequestInit = {}) {
  const s = await requireSp();
  const token = await getToken(s.credentials);
  const res = await fetch(path.startsWith("http") ? path : `${GRAPH}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.headers || {}) },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Graph ${res.status}: ${await res.text()}`);
  return res;
}

/** siteId และ driveId (document library) ที่เลือกไว้ในหลังบ้าน */
export async function getSiteAndDrive() {
  const s = await sp();
  if (!s) return { siteId: "media", driveId: "media" };
  return { siteId: s.siteId, driveId: s.driveId };
}

/** Root path ที่แอปเข้าถึงได้ (หลังบ้าน › ตั้งค่าระบบ › ตั้งค่าการจัดเก็บข้อมูล · "" = รากของคลังเอกสาร) */
export async function rootFolder() {
  return cleanPath((await getStorageSettings()).root);
}
/** path ย่อยของเอกสารแต่ละประเภท (สัมพัทธ์กับ Root path) */
export async function storagePath(kind: "uploads" | "customers" | "quotations" | "services") {
  return cleanPath((await getStorageSettings()).paths[kind]);
}
/** โฟลเดอร์โลโก้ลูกค้า (path เต็มในคลังเอกสาร = Root path / path ย่อย) */
export async function customerFolder() {
  return resolveFolder(await storagePath("customers"));
}

export async function resolveFolder(sub = "") {
  return [await rootFolder(), cleanPath(sub)].filter(Boolean).join("/");
}

function folderUrl(driveId: string, fullPath: string, suffix: string) {
  return fullPath ? `/drives/${driveId}/root:/${encodePath(fullPath)}:${suffix}` : `/drives/${driveId}/root${suffix}`;
}

// ---------- เก็บในฐานข้อมูล (ยังไม่เชื่อมต่อ SharePoint) ----------
async function mediaUpload(target: string, body: ArrayBuffer, contentType: string): Promise<DriveItem> {
  const m = await prisma.media.create({
    data: { name: target.slice(0, 300), mime: contentType, size: body.byteLength, data: Buffer.from(body) },
  });
  return { id: MEDIA + m.id, name: target.split("/").pop() ?? target, size: body.byteLength, file: { mimeType: contentType } };
}
async function mediaDownload(itemId: string) {
  const m = await prisma.media.findUnique({ where: { id: itemId.slice(MEDIA.length) } });
  if (!m) throw new Error("ไม่พบไฟล์");
  return new Response(new Uint8Array(m.data), { headers: { "Content-Type": m.mime, "Content-Length": String(m.size) } });
}

// ---------- ฟังก์ชันเดิมของต้นทาง ----------

/** รายการไฟล์ในโฟลเดอร์ (path สัมพัทธ์กับโฟลเดอร์หลัก) — ต้องเชื่อมต่อ SharePoint */
export async function listFiles(folderPath = ""): Promise<DriveItem[]> {
  const { driveId } = await requireSp();
  const data = await (await graphFetch(folderUrl(driveId, await resolveFolder(folderPath), "/children"))).json();
  return data.value as DriveItem[];
}

/** ตรวจว่าไฟล์อยู่ภายใต้โฟลเดอร์หลักจริง (กันดาวน์โหลดไฟล์นอกโฟลเดอร์ที่อนุญาต) */
async function assertInRoot(driveId: string, itemId: string) {
  const root = await rootFolder();
  if (!root) return;
  const item = await (await graphFetch(`/drives/${driveId}/items/${encodeURIComponent(itemId)}?$select=id,parentReference`)).json();
  const raw: string = item.parentReference?.path ?? "";
  const parent = decodeURIComponent(raw.split("root:")[1] ?? "").replace(/^\/+/, "");
  if (parent !== root && !parent.startsWith(root + "/")) throw new Error("Forbidden: file is outside the base folder");
}

/** ดาวน์โหลดไฟล์ (คืนค่าเป็น Response) */
export async function downloadFile(itemId: string) {
  if (itemId.startsWith(MEDIA)) return mediaDownload(itemId);
  const { driveId } = await requireSp();
  await assertInRoot(driveId, itemId);
  return graphFetch(`/drives/${driveId}/items/${encodeURIComponent(itemId)}/content`);
}

/** อัปโหลดไฟล์เล็ก (< 4MB) — folderPath สัมพัทธ์กับ Root path ไม่ระบุ = path "ไฟล์แนบทั่วไป" */
export async function uploadSmallFile(fileName: string, body: ArrayBuffer, folderPath?: string) {
  const name = cleanPath(fileName);
  if (!name || name.includes("/")) throw new Error(`Invalid file name: ${fileName}`);
  const target = [await resolveFolder(folderPath || (await storagePath("uploads"))), name].filter(Boolean).join("/");
  const s = await sp();
  if (!s) return mediaUpload(target, body, "application/octet-stream");
  const res = await graphFetch(`/drives/${s.driveId}/root:/${encodePath(target)}:/content`, { method: "PUT", body });
  return (await res.json()) as DriveItem;
}

/** อัปโหลดไฟล์ไปยัง path เต็มในคลังเอกสาร (ทับไฟล์เดิมถ้าชื่อซ้ำ) */
export async function uploadToPath(fullPath: string, body: ArrayBuffer, contentType = "application/octet-stream") {
  const target = cleanPath(fullPath);
  if (!target) throw new Error("Invalid path");
  const s = await sp();
  if (!s) return mediaUpload(target, body, contentType);
  const res = await graphFetch(`/drives/${s.driveId}/root:/${encodePath(target)}:/content`, {
    method: "PUT",
    body,
    headers: { "Content-Type": contentType },
  });
  return (await res.json()) as DriveItem;
}

/** ดาวน์โหลดไฟล์ตาม id โดยไม่ตรวจโฟลเดอร์หลัก — ใช้กับไฟล์ที่ระบบอ้างถึงเองเท่านั้น (เช่น โลโก้ลูกค้า) */
export async function downloadById(itemId: string) {
  if (itemId.startsWith(MEDIA)) return mediaDownload(itemId);
  const { driveId } = await requireSp();
  return graphFetch(`/drives/${driveId}/items/${encodeURIComponent(itemId)}/content`);
}

export async function deleteById(itemId: string) {
  if (itemId.startsWith(MEDIA)) {
    await prisma.media.deleteMany({ where: { id: itemId.slice(MEDIA.length) } });
    return;
  }
  const { driveId } = await requireSp();
  await graphFetch(`/drives/${driveId}/items/${encodeURIComponent(itemId)}`, { method: "DELETE" });
}
