import { createHash } from "node:crypto";

// เรียก Microsoft Graph แบบ app-only (client credentials) — ใช้ฝั่งเซิร์ฟเวอร์เท่านั้น

export type MsCredentials = { tenantId: string; clientId: string; clientSecret: string };

export class GraphError extends Error {
  constructor(
    message: string,
    public status = 0,
    public code = ""
  ) {
    super(message);
    this.name = "GraphError";
  }
}

const TIMEOUT_MS = 15_000;
const tokens = new Map<string, { token: string; expires: number }>();

const cacheKey = (c: MsCredentials) =>
  createHash("sha256").update(`${c.tenantId}\0${c.clientId}\0${c.clientSecret}`).digest("hex");

// ข้อความจาก Microsoft Entra ที่พบบ่อย → คำอธิบายที่แก้ไขได้
const TOKEN_ERRORS: Record<string, string> = {
  AADSTS90002: "ไม่พบ Tenant นี้ — ตรวจ Directory (tenant) ID",
  AADSTS900023: "รูปแบบ Tenant ID ไม่ถูกต้อง",
  AADSTS700016: "ไม่พบแอปนี้ใน Tenant — ตรวจ Application (client) ID",
  AADSTS7000215: "Client secret ไม่ถูกต้อง (ต้องใช้ช่อง Value ไม่ใช่ Secret ID)",
  AADSTS7000222: "Client secret หมดอายุแล้ว — สร้างใหม่ใน Microsoft Entra แล้วกรอกที่นี่",
  AADSTS700024: "เวลาของเซิร์ฟเวอร์ไม่ตรง — ตรวจนาฬิกาของเซิร์ฟเวอร์",
};

function tokenError(data: { error?: string; error_description?: string }) {
  const desc = String(data?.error_description ?? "");
  const code = desc.match(/AADSTS\d+/)?.[0] ?? "";
  return (
    TOKEN_ERRORS[code] ??
    `ขอสิทธิ์จาก Microsoft ไม่สำเร็จ${code ? ` (${code})` : ""}: ${desc.split(/\r?\n/)[0] || data?.error || "unknown error"}`
  );
}

/** access token ของ Microsoft Graph (cache ไว้จนใกล้หมดอายุ) */
export async function getToken(c: MsCredentials): Promise<string> {
  const k = cacheKey(c);
  const hit = tokens.get(k);
  if (hit && hit.expires > Date.now() + 60_000) return hit.token;

  let res: Response;
  try {
    res = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(c.tenantId)}/oauth2/v2.0/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: c.clientId,
        client_secret: c.clientSecret,
        scope: "https://graph.microsoft.com/.default",
        grant_type: "client_credentials",
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new GraphError("เชื่อมต่อ Microsoft ไม่ได้ — ตรวจว่าเซิร์ฟเวอร์ออกอินเทอร์เน็ตได้");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw new GraphError(tokenError(data), res.status, String(data.error ?? ""));
  tokens.set(k, { token: data.access_token, expires: Date.now() + Number(data.expires_in ?? 3600) * 1000 });
  return data.access_token as string;
}

function graphError(status: number, code: string, message: string) {
  if (status === 401) return "Microsoft ปฏิเสธการเข้าถึง — ตรวจว่ากด Grant admin consent ให้แอปแล้ว";
  if (status === 403)
    return (
      "แอปยังไม่มีสิทธิ์เข้าถึง SharePoint — เพิ่มสิทธิ์ Microsoft Graph แบบ Application " +
      "Sites.Selected แล้วกด Grant admin consent และให้สิทธิ์แอปกับไซต์นี้ (ดูคู่มือ) " +
      "· ไม่แนะนำ Sites.ReadWrite.All (เข้าถึงทุกไซต์ในองค์กร)"
    );
  if (status === 404) return "ไม่พบข้อมูลที่ขอใน SharePoint";
  if (status === 429 || status === 503) return "Microsoft จำกัดจำนวนคำขอชั่วคราว ลองใหม่อีกครั้งในอีกสักครู่";
  return `Microsoft Graph ตอบกลับ ${status}${code ? ` (${code})` : ""}${message ? `: ${message}` : ""}`;
}

/** เรียก Microsoft Graph v1.0 — path เริ่มด้วย "/" เช่น "/sites/root" */
export async function graph<T>(c: MsCredentials, path: string, init: RequestInit = {}): Promise<T> {
  const token = await getToken(c);
  let res: Response;
  try {
    res = await fetch(`https://graph.microsoft.com/v1.0${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json", ...init.headers },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new GraphError("เชื่อมต่อ Microsoft Graph ไม่ได้ — ตรวจว่าเซิร์ฟเวอร์ออกอินเทอร์เน็ตได้");
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = String(data?.error?.code ?? "");
    throw new GraphError(graphError(res.status, code, String(data?.error?.message ?? "")), res.status, code);
  }
  return data as T;
}

/** ล้าง token ที่ cache ไว้ (เรียกเมื่อเปลี่ยน secret) */
export function clearTokenCache() {
  tokens.clear();
}
