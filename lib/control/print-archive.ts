import { prisma } from "@/lib/control/db";
import { getSharePoint } from "@/lib/microsoft/settings";
import { getSiteAndDrive, uploadSmallFile } from "@/lib/control/graph";
import { renderPrintPdf } from "@/lib/control/pdf";

// เก็บ PDF ของทุกเอกสารที่มีหน้าพิมพ์ (/control-company/print/<kind>/<id>) ลง SharePoint หรือ OneDrive (ตามที่ตั้งค่าไว้)
// ไฟล์อยู่ที่ <โฟลเดอร์หลัก>/<folder>/<ปี พ.ศ.>/<เลขเอกสาร>.pdf (ชื่อซ้ำ = เขียนทับด้วยฉบับล่าสุด)
// เพิ่มหน้าพิมพ์ใหม่ → เพิ่มรายการใน PRINT_DOCS ด้วย ชื่อ key ต้องตรงกับโฟลเดอร์ใต้ /control-company/print/

type DocInfo = { number: string; yearBE: number };

export const PRINT_DOCS: Record<string, { label: string; folder: string; find: (id: string) => Promise<DocInfo | null> }> = {
  quotations: {
    label: "ใบเสนอราคา",
    folder: "Quotations",
    find: (id) => prisma.quotation.findUnique({ where: { id }, select: { number: true, yearBE: true } }),
  },
  services: {
    label: "Service Report",
    folder: "ServiceReports",
    find: async (id) => {
      const r = await prisma.serviceReport.findUnique({ where: { id }, select: { number: true, date: true } });
      return r && { number: r.number, yearBE: r.date.getUTCFullYear() + 543 };
    },
  },
};

/** ชื่อไฟล์ที่ SharePoint รับได้ (ห้าม " * : < > ? / \ | และช่องว่าง/จุดหัวท้าย) */
const safeName = (s: string) => s.replace(/["*:<>?/\\|#%]/g, "-").replace(/\s+/g, " ").trim().replace(/^\.+|\.+$/g, "") || "document";

export class ArchiveError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function archivePrintPdf(kind: string, id: string, sessionToken: string, uploaderEmail?: string) {
  const def = Object.hasOwn(PRINT_DOCS, kind) ? PRINT_DOCS[kind] : null;
  if (!def || !/^[\w-]{1,64}$/.test(id)) throw new ArchiveError("ไม่รู้จักเอกสารนี้", 400);
  const sp = await getSharePoint();
  if (!sp)
    throw new ArchiveError("ยังไม่ได้เชื่อมต่อ SharePoint / OneDrive — ตั้งค่าที่หลังบ้าน › ตั้งค่าระบบ › เชื่อมต่อ Microsoft", 409);
  const doc = await def.find(id);
  if (!doc) throw new ArchiveError("ไม่พบเอกสาร", 404);

  const pdf = await renderPrintPdf(`/control-company/print/${kind}/${id}`, sessionToken);
  const name = `${safeName(doc.number)}.pdf`;
  const folder = `${def.folder}/${doc.yearBE}`;
  const body = pdf.buffer.slice(pdf.byteOffset, pdf.byteOffset + pdf.byteLength) as ArrayBuffer;
  const item = await uploadSmallFile(name, body, folder);

  // บันทึกข้อมูลไฟล์ (ตาราง cc_files) ให้ค้นย้อนหลังได้
  const { driveId } = await getSiteAndDrive();
  const user = uploaderEmail ? await prisma.user.findUnique({ where: { email: uploaderEmail }, select: { id: true } }) : null;
  const meta = {
    driveId,
    name: item.name,
    mimeType: item.file?.mimeType ?? "application/pdf",
    size: item.size != null ? BigInt(item.size) : BigInt(pdf.byteLength),
    webUrl: item.webUrl ?? null,
    spModifiedAt: item.lastModifiedDateTime ? new Date(item.lastModifiedDateTime) : new Date(),
    uploadedById: user?.id ?? null,
  };
  await prisma.file.upsert({ where: { driveItemId: item.id }, create: { driveItemId: item.id, ...meta }, update: meta });

  return { name: item.name, folder, webUrl: item.webUrl ?? null, label: def.label, place: sp.label };
}
