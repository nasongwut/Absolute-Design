import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/admin-auth";
import { controlApiDenied, getCurrentUser } from "@/lib/control/session";
import { ArchiveError, archivePrintPdf } from "@/lib/control/print-archive";

// POST /api/control-company/print-pdf  { kind: "quotations" | "services", id }
// สร้าง PDF จากหน้าพิมพ์ แล้วบันทึกลง SharePoint — หน้าพิมพ์เรียกทุกครั้งที่สั่งพิมพ์ / บันทึก PDF
// สิทธิ์เท่ากับการพิมพ์เอกสาร (ระบบควบคุมบริษัท > ดู)
export async function POST(req: NextRequest) {
  const denied = await controlApiDenied("view");
  if (denied) return denied;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return Response.json({ ok: false, message: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { kind?: unknown; id?: unknown };
  try {
    const me = await getCurrentUser();
    const saved = await archivePrintPdf(String(body.kind ?? ""), String(body.id ?? ""), token, me?.email);
    return Response.json({ ok: true, ...saved });
  } catch (e) {
    const status = e instanceof ArchiveError ? e.status : 500;
    return Response.json({ ok: false, message: (e as Error).message }, { status });
  }
}
