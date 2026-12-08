import { normalizeFolder, normalizeSiteUrl } from "@/lib/microsoft/sharepoint";

// ตรวจข้อมูลที่ส่งมาจากหน้าตั้งค่า (ใช้ทั้งบันทึกและทดสอบ)

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i;
const EMAIL = /^[^\s@/]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

export type Storage = "sharepoint" | "onedrive";

export type MicrosoftForm = {
  enabled: boolean;
  tenantId: string;
  clientId: string;
  clientSecret: string; // "" = ใช้ค่าเดิม
  clearSecret: boolean;
  secretExpiresAt: Date | null;
  storage: Storage;
  oneDriveUser: string; // อีเมลบัญชีองค์กรที่เป็นเจ้าของ OneDrive
  siteUrl: string;
  driveId: string;
  folderPath: string;
};

export function parseMicrosoftForm(body: unknown): { form?: MicrosoftForm; error?: string } {
  if (!body || typeof body !== "object") return { error: "ข้อมูลไม่ถูกต้อง" };
  const b = body as Record<string, unknown>;
  const str = (k: string) => (typeof b[k] === "string" ? (b[k] as string).trim() : "");

  const tenantId = str("tenantId");
  if (tenantId && !GUID.test(tenantId) && !DOMAIN.test(tenantId))
    return { error: "Tenant ID ต้องเป็นรหัสแบบ GUID หรือโดเมน เช่น contoso.onmicrosoft.com" };
  const clientId = str("clientId");
  if (clientId && !GUID.test(clientId)) return { error: "Client ID ต้องเป็นรหัสแบบ GUID (xxxxxxxx-xxxx-...)" };
  const clientSecret = str("clientSecret");
  if (clientSecret.length > 512) return { error: "Client secret ยาวเกินไป" };

  const storage: Storage = str("storage") === "onedrive" ? "onedrive" : "sharepoint";
  const oneDriveUser = str("oneDriveUser").toLowerCase();
  if (oneDriveUser && (oneDriveUser.length > 254 || !EMAIL.test(oneDriveUser)))
    return { error: "อีเมลเจ้าของ OneDrive ไม่ถูกต้อง (ต้องเป็นบัญชีองค์กร เช่น files@contoso.com)" };

  const rawSite = str("siteUrl");
  const siteUrl = rawSite ? normalizeSiteUrl(rawSite) : "";
  if (rawSite && !siteUrl) return { error: "URL ของไซต์ต้องเป็น https://<ชื่อ>.sharepoint.com/sites/<ชื่อไซต์>" };

  const folderPath = normalizeFolder(str("folderPath"));
  if (folderPath === null) return { error: "ชื่อโฟลเดอร์ไม่ถูกต้อง (ห้ามมี : * ? \" < > | # % หรือ ..)" };

  const exp = str("secretExpiresAt");
  let secretExpiresAt: Date | null = null;
  if (exp) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(exp) || Number.isNaN(Date.parse(exp))) return { error: "วันหมดอายุไม่ถูกต้อง" };
    secretExpiresAt = new Date(`${exp}T00:00:00Z`);
  }

  return {
    form: {
      enabled: b.enabled === true,
      tenantId,
      clientId,
      clientSecret,
      clearSecret: b.clearSecret === true,
      secretExpiresAt,
      storage,
      oneDriveUser,
      siteUrl,
      driveId: str("driveId").slice(0, 200),
      folderPath,
    },
  };
}

/** ข้อมูลที่ต้องกรอกตามที่เก็บไฟล์ที่เลือก ("" = ครบแล้ว) */
export function missingLocation(f: MicrosoftForm) {
  if (f.storage === "onedrive") return f.oneDriveUser ? "" : "อีเมลเจ้าของ OneDrive";
  return f.siteUrl ? "" : "URL ของไซต์";
}
