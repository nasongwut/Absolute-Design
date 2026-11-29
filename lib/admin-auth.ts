import { cookies } from "next/headers";

// TODO: ตรวจ session/JWT จริง (ตอนนี้เช็กแค่ว่ามี cookie)
export async function isAdmin() {
  const store = await cookies();
  return Boolean(store.get("admin_session")?.value);
}
