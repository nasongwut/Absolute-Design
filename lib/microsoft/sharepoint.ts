import { GraphError, graph, type MsCredentials } from "@/lib/microsoft/graph";

// ไซต์ / คลังเอกสาร / โฟลเดอร์ของ SharePoint ผ่าน Microsoft Graph

export type SpSite = { id: string; displayName: string; webUrl: string };
export type SpDrive = { id: string; name: string; webUrl: string };
export type SpItem = {
  id: string;
  name: string;
  webUrl: string;
  size?: number;
  folder?: { childCount: number };
  file?: { mimeType: string };
  lastModifiedDateTime?: string;
};

/** แยก URL ของไซต์ → hostname + path ของไซต์ (ตัดส่วนเกิน เช่น /Shared Documents/... หรือ /SitePages/Home.aspx) */
export function parseSiteUrl(input: string): { hostname: string; path: string } | null {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || !/^[a-z0-9-]+\.sharepoint\.com$/i.test(u.hostname)) return null;
  let parts: string[];
  try {
    parts = u.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  } catch {
    return null;
  }
  const path = parts.length >= 2 && /^(sites|teams)$/i.test(parts[0]) ? `/${parts[0].toLowerCase()}/${parts[1]}` : "";
  return { hostname: u.hostname.toLowerCase(), path };
}

/** URL ของไซต์ในรูปแบบมาตรฐาน ("" = URL ไม่ถูกต้อง) */
export function normalizeSiteUrl(input: string) {
  const p = parseSiteUrl(input);
  return p ? `https://${p.hostname}${p.path}` : "";
}

/** โฟลเดอร์ในรูปแบบ "a/b/c" (null = ไม่ถูกต้อง) */
export function normalizeFolder(input: string): string | null {
  const parts = input.replace(/\\/g, "/").split("/").map((s) => s.trim()).filter(Boolean);
  if (parts.some((s) => s === "." || s === ".." || /[:*?"<>|#%]/.test(s))) return null;
  const path = parts.join("/");
  return path.length > 400 ? null : path;
}

const encodePath = (path: string) => path.split("/").filter(Boolean).map(encodeURIComponent).join("/");

export async function resolveSite(c: MsCredentials, siteUrl: string): Promise<SpSite> {
  const p = parseSiteUrl(siteUrl);
  if (!p) throw new GraphError("URL ของไซต์ต้องเป็น https://<ชื่อ>.sharepoint.com/sites/<ชื่อไซต์>");
  const ref = p.path ? `${p.hostname}:/${encodePath(p.path)}` : p.hostname;
  try {
    return await graph<SpSite>(c, `/sites/${ref}?$select=id,displayName,webUrl`);
  } catch (e) {
    if (e instanceof GraphError && e.status === 404)
      throw new GraphError(`ไม่พบไซต์ ${normalizeSiteUrl(siteUrl)} — ตรวจ URL ของไซต์ SharePoint`, 404, e.code);
    throw e;
  }
}

export async function listDrives(c: MsCredentials, siteId: string): Promise<SpDrive[]> {
  const res = await graph<{ value: SpDrive[] }>(
    c,
    `/sites/${siteId}/drives?$select=id,name,webUrl` // site id จาก Graph เอง ("host,guid,guid")
  );
  return res.value ?? [];
}

/** ตรวจว่าโฟลเดอร์มีอยู่จริงในคลังเอกสาร ("" = รากของคลัง) */
export async function getFolder(c: MsCredentials, driveId: string, folderPath: string): Promise<SpItem> {
  const at = folderPath ? `root:/${encodePath(folderPath)}` : "root";
  let item: SpItem;
  try {
    item = await graph<SpItem>(c, `/drives/${encodeURIComponent(driveId)}/${at}?$select=id,name,webUrl,folder`);
  } catch (e) {
    if (e instanceof GraphError && e.status === 404)
      throw new GraphError(`ไม่พบโฟลเดอร์ "${folderPath}" ในคลังเอกสารที่เลือก — สร้างใน SharePoint ก่อน หรือเว้นว่าง`, 404, e.code);
    throw e;
  }
  if (!item.folder) throw new GraphError(`"${folderPath}" เป็นไฟล์ ไม่ใช่โฟลเดอร์`);
  return item;
}

/** รายการไฟล์/โฟลเดอร์ในโฟลเดอร์ (path ต่อจากโฟลเดอร์หลัก) */
export async function listChildren(c: MsCredentials, driveId: string, folderPath: string): Promise<SpItem[]> {
  const at = folderPath ? `root:/${encodePath(folderPath)}:` : "root";
  const res = await graph<{ value: SpItem[] }>(
    c,
    `/drives/${encodeURIComponent(driveId)}/${at}/children?$select=id,name,webUrl,size,folder,file,lastModifiedDateTime&$top=200`
  );
  return res.value ?? [];
}

export type VerifyResult = { site: SpSite; drives: SpDrive[]; drive: SpDrive | null; folder: SpItem | null };

/** OneDrive ของบัญชีองค์กร (ต้องมีสิทธิ์ Files.ReadWrite.All แบบ Application) */
export async function resolveOneDrive(c: MsCredentials, email: string): Promise<SpDrive> {
  try {
    return await graph<SpDrive>(c, `/users/${encodeURIComponent(email)}/drive?$select=id,name,webUrl`);
  } catch (e) {
    if (e instanceof GraphError && e.status === 404)
      throw new GraphError(`ไม่พบ OneDrive ของ ${email} — บัญชีต้องมี license และเคยเปิด OneDrive อย่างน้อยครั้งหนึ่ง`, 404, e.code);
    if (e instanceof GraphError && e.status === 403)
      throw new GraphError("แอปยังไม่มีสิทธิ์เข้า OneDrive — เพิ่มสิทธิ์ Files.ReadWrite.All (Application) แล้วกด Grant admin consent", 403, e.code);
    throw e;
  }
}

/** ตรวจการเชื่อมต่อครบทุกขั้น: token → ไซต์ (หรือ OneDrive) → คลังเอกสาร → โฟลเดอร์ */
export async function verify(
  c: MsCredentials,
  opts: { storage?: "sharepoint" | "onedrive"; oneDriveUser?: string; siteUrl: string; driveId?: string; folderPath?: string }
): Promise<VerifyResult> {
  if (opts.storage === "onedrive") {
    const drive = await resolveOneDrive(c, opts.oneDriveUser ?? "");
    const folder = await getFolder(c, drive.id, opts.folderPath ?? "");
    const site = { id: "", displayName: `OneDrive ของ ${opts.oneDriveUser}`, webUrl: drive.webUrl };
    return { site, drives: [drive], drive, folder };
  }
  const site = await resolveSite(c, opts.siteUrl);
  const drives = await listDrives(c, site.id);
  if (!opts.driveId) return { site, drives, drive: null, folder: null };
  const drive = drives.find((d) => d.id === opts.driveId) ?? null;
  if (!drive) throw new GraphError("ไม่พบคลังเอกสารที่เลือกในไซต์นี้ — กดทดสอบแล้วเลือกใหม่");
  const folder = await getFolder(c, drive.id, opts.folderPath ?? "");
  return { site, drives, drive, folder };
}
