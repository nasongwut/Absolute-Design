import { prisma } from "@/lib/prisma";
import { getToken } from "@/lib/microsoft/graph";
import { getSharePoint, getStorageSettings } from "@/lib/microsoft/settings";
import { GraphError, UserFacingError, logInternal } from "@/lib/control/errors";
import { BAD_NAME_CHARS } from "@/lib/control/file-types";

// แทน lib/graph.ts ของต้นทาง (MSAL + .env) — ฟังก์ชันชื่อเดิม แต่ใช้การเชื่อมต่อ SharePoint ที่เก็บในฐานข้อมูล
// (หลังบ้าน › ตั้งค่าระบบ › ตั้งค่า Key ต่างๆ / ตั้งค่าการจัดเก็บข้อมูล)
// ยังไม่เชื่อมต่อ SharePoint → ไฟล์ (เช่น โลโก้ลูกค้า) เก็บในตาราง media แทน id ขึ้นต้น "media_"
//   (isPublic = false → /media/[id] ไม่เสิร์ฟ ดาวน์โหลดได้ผ่าน route ที่ตรวจสิทธิ์เท่านั้น)
// เชื่อมต่อ SharePoint แล้ว → ต้องตั้ง Root path เสมอ ทุกการอ่าน/เขียนถูกจำกัดให้อยู่ใต้ Root path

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
  if (parts.some((x) => x === "." || x === "..")) throw new UserFacingError("ที่อยู่โฟลเดอร์ไม่ถูกต้อง", 400);
  return parts.join("/");
}
/** path ที่ผู้ใช้ส่งมา (เช่น ?folder=) — ห้าม .. และอักขระ : * ? " < > | # % */
export function userFolder(p = ""): string {
  const clean = cleanPath(p);
  if (clean.length > 400 || BAD_NAME_CHARS.test(clean)) throw new UserFacingError('ชื่อโฟลเดอร์ไม่ถูกต้อง (ห้ามใช้ : * ? " < > | # % และ ..)', 400);
  return clean;
}
const encodePath = (p: string) => p.split("/").map(encodeURIComponent).join("/");

const ROOT_MISSING =
  "ยังไม่ได้ตั้ง Root path ของระบบ — ตั้งค่าที่หลังบ้าน › ตั้งค่าระบบ › ตั้งค่าการจัดเก็บข้อมูล (ระบบไม่เปิดให้เข้าถึงทั้งคลังเอกสาร)";

async function sp() {
  return getSharePoint(); // null = ยังไม่เปิดใช้งาน / ตั้งค่าไม่ครบ
}
async function requireSp() {
  const s = await sp();
  if (!s) throw new UserFacingError("ยังไม่ได้เชื่อมต่อ SharePoint / OneDrive — ตั้งค่าที่หลังบ้าน › ตั้งค่าระบบ › ตั้งค่า Key ต่างๆ", 409);
  return s;
}
/** Root path ต้องตั้งไว้เสมอเมื่อใช้ SharePoint (fail closed — ไม่ตั้ง = ปฏิเสธ ไม่ใช่เปิดทั้งคลังเอกสาร) */
async function requireRoot() {
  const root = await rootFolder();
  if (!root) throw new UserFacingError(ROOT_MISSING, 409);
  return root;
}

export async function graphFetch(path: string, init: RequestInit = {}) {
  const s = await requireSp();
  const token = await getToken(s.credentials);
  const res = await fetch(path.startsWith("http") ? path : `${GRAPH}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.headers || {}) },
    cache: "no-store",
  });
  if (!res.ok) {
    // เนื้อหา error ของ Graph (request id, drive/item id) เก็บใน log ฝั่งเซิร์ฟเวอร์เท่านั้น
    const ref = logInternal("graph", `${init.method ?? "GET"} ${res.status}: ${(await res.text().catch(() => "")).slice(0, 2000)}`);
    throw new GraphError(res.status, ref);
  }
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
    // isPublic: false = ไฟล์ภายใน ห้ามเสิร์ฟผ่าน /media/[id] (สาธารณะ)
    data: { name: target.slice(0, 300), mime: contentType, size: body.byteLength, data: Buffer.from(body), isPublic: false },
  });
  return { id: MEDIA + m.id, name: target.split("/").pop() ?? target, size: body.byteLength, file: { mimeType: contentType } };
}
async function mediaDownload(itemId: string) {
  const m = await prisma.media.findFirst({ where: { id: itemId.slice(MEDIA.length), isPublic: false } });
  if (!m) throw new UserFacingError("ไม่พบไฟล์", 404);
  return new Response(new Uint8Array(m.data), { headers: { "Content-Type": m.mime, "Content-Length": String(m.size) } });
}

// ---------- ฟังก์ชันเดิมของต้นทาง ----------

/** รายการไฟล์ในโฟลเดอร์ (path สัมพัทธ์กับ Root path) — ต้องเชื่อมต่อ SharePoint และตั้ง Root path */
export async function listFiles(folderPath = ""): Promise<DriveItem[]> {
  const { driveId } = await requireSp();
  const root = await requireRoot();
  const full = [root, userFolder(folderPath)].filter(Boolean).join("/");
  const data = await (await graphFetch(folderUrl(driveId, full, "/children"))).json();
  return data.value as DriveItem[];
}

/** ตรวจว่าไฟล์อยู่ภายใต้ Root path จริง (กันดาวน์โหลดไฟล์นอกโฟลเดอร์ที่อนุญาต) — ไม่ตั้ง Root path = ปฏิเสธ */
async function assertInRoot(driveId: string, itemId: string) {
  const root = await requireRoot();
  const item = await (await graphFetch(`/drives/${driveId}/items/${encodeURIComponent(itemId)}?$select=id,parentReference`)).json();
  const raw: string = item.parentReference?.path ?? "";
  const parent = decodeURIComponent(raw.split("root:")[1] ?? "").replace(/^\/+/, "");
  if (parent !== root && !parent.startsWith(root + "/")) throw new UserFacingError("ไม่มีสิทธิ์เข้าถึงไฟล์นี้ (อยู่นอกโฟลเดอร์ของระบบ)", 403);
}

/** ดาวน์โหลดไฟล์ (คืนค่าเป็น Response) — ผู้เรียกต้องตรวจก่อนว่า id อยู่ในตาราง cc_files */
export async function downloadFile(itemId: string) {
  if (itemId.startsWith(MEDIA)) return mediaDownload(itemId);
  const { driveId } = await requireSp();
  await assertInRoot(driveId, itemId);
  return graphFetch(`/drives/${driveId}/items/${encodeURIComponent(itemId)}/content`);
}

type UploadOpts = {
  /** rename = ชื่อซ้ำให้ SharePoint ตั้งชื่อใหม่ (ไม่เขียนทับ — ค่าเริ่มต้น) · replace = ทับไฟล์เดิม (เฉพาะไฟล์ที่ระบบสร้างเอง เช่น PDF เอกสาร) */
  conflict?: "rename" | "replace";
  contentType?: string;
};

/** อัปโหลดไฟล์เล็ก (< 4MB) — folderPath สัมพัทธ์กับ Root path ไม่ระบุ = path "ไฟล์แนบทั่วไป" */
export async function uploadSmallFile(fileName: string, body: ArrayBuffer, folderPath?: string, opts: UploadOpts = {}) {
  const name = cleanPath(fileName);
  if (!name || name.includes("/") || BAD_NAME_CHARS.test(name)) throw new UserFacingError("ชื่อไฟล์ไม่ถูกต้อง", 400);
  const contentType = opts.contentType ?? "application/octet-stream";
  const s = await sp();
  if (s) await requireRoot();
  const target = [await resolveFolder(folderPath || (await storagePath("uploads"))), name].filter(Boolean).join("/");
  if (!s) return mediaUpload(target, body, contentType);
  const conflict = opts.conflict ?? "rename";
  const res = await graphFetch(`/drives/${s.driveId}/root:/${encodePath(target)}:/content?@microsoft.graph.conflictBehavior=${conflict}`, {
    method: "PUT",
    body,
    headers: { "Content-Type": contentType },
  });
  return (await res.json()) as DriveItem;
}

/** อัปโหลดไฟล์ไปยัง path เต็มในคลังเอกสาร (ทับไฟล์เดิมถ้าชื่อซ้ำ — ใช้กับไฟล์ที่ระบบตั้งชื่อเอง เช่น โลโก้ลูกค้า) ต้องอยู่ใต้ Root path */
export async function uploadToPath(fullPath: string, body: ArrayBuffer, contentType = "application/octet-stream") {
  const target = cleanPath(fullPath);
  if (!target) throw new UserFacingError("ที่อยู่ไฟล์ไม่ถูกต้อง", 400);
  const s = await sp();
  if (!s) return mediaUpload(target, body, contentType);
  const root = await requireRoot();
  if (!target.startsWith(root + "/")) throw new UserFacingError("ไม่อนุญาตให้บันทึกไฟล์นอก Root path ของระบบ", 403);
  const res = await graphFetch(`/drives/${s.driveId}/root:/${encodePath(target)}:/content?@microsoft.graph.conflictBehavior=replace`, {
    method: "PUT",
    body,
    headers: { "Content-Type": contentType },
  });
  return (await res.json()) as DriveItem;
}

/** ดาวน์โหลดไฟล์ตาม id โดยไม่ตรวจโฟลเดอร์หลัก — ใช้กับไฟล์ที่ระบบอ้างถึงเองเท่านั้น (id มาจากฐานข้อมูล เช่น โลโก้ลูกค้า) */
export async function downloadById(itemId: string) {
  if (itemId.startsWith(MEDIA)) return mediaDownload(itemId);
  const { driveId } = await requireSp();
  return graphFetch(`/drives/${driveId}/items/${encodeURIComponent(itemId)}/content`);
}

/** ลบไฟล์ตาม id (id มาจากฐานข้อมูลเท่านั้น) */
export async function deleteById(itemId: string) {
  if (itemId.startsWith(MEDIA)) {
    await prisma.media.deleteMany({ where: { id: itemId.slice(MEDIA.length), isPublic: false } });
    return;
  }
  const { driveId } = await requireSp();
  await graphFetch(`/drives/${driveId}/items/${encodeURIComponent(itemId)}`, { method: "DELETE" });
}
