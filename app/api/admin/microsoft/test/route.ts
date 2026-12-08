import { NextResponse } from "next/server";
import { getAdminWith } from "@/lib/admin-auth";
import { GraphError } from "@/lib/microsoft/graph";
import { verify } from "@/lib/microsoft/sharepoint";
import { missingLocation, parseMicrosoftForm } from "@/lib/microsoft/form";
import { credentialsOf, getMicrosoftRow } from "@/lib/microsoft/settings";

// ทดสอบการเชื่อมต่อด้วยค่าในฟอร์ม (ยังไม่บันทึก) — ได้ชื่อไซต์และรายการคลังเอกสารให้เลือก
// client secret ที่เว้นว่าง = ใช้ค่าที่บันทึกไว้

export async function POST(req: Request) {
  if (!(await getAdminWith("company", "edit")))
    return NextResponse.json({ ok: false, message: "ไม่มีสิทธิ์แก้ไขการตั้งค่านี้" }, { status: 403 });

  const { form, error } = parseMicrosoftForm(await req.json().catch(() => null));
  if (!form) return NextResponse.json({ ok: false, message: error }, { status: 400 });
  const missing = missingLocation(form);
  if (!form.tenantId || !form.clientId || missing)
    return NextResponse.json({ ok: false, message: `กรอก Tenant ID, Client ID และ${missing || "ข้อมูลที่เก็บไฟล์"}ให้ครบ` }, { status: 400 });

  const current = await getMicrosoftRow();
  form.folderPath = current.folderPath; // Root path จากแท็บ "ตั้งค่าการจัดเก็บข้อมูล"
  const creds = credentialsOf(
    { ...current, tenantId: form.tenantId, clientId: form.clientId, clientSecretEnc: form.clearSecret ? "" : current.clientSecretEnc },
    form.clientSecret
  );
  if (!creds) return NextResponse.json({ ok: false, message: "กรอก Client secret" }, { status: 400 });

  try {
    const r = await verify(creds, form);
    return NextResponse.json({
      ok: true,
      site: { name: r.site.displayName, webUrl: r.site.webUrl },
      drives: r.drives.map((d) => ({ id: d.id, name: d.name, webUrl: d.webUrl })),
      folderUrl: r.folder?.webUrl ?? "",
    });
  } catch (e) {
    return NextResponse.json({
      ok: false,
      message: e instanceof GraphError ? e.message : "ทดสอบไม่สำเร็จ",
    });
  }
}
