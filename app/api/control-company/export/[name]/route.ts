import { controlApiDenied } from "@/lib/control/session";
import { prisma } from "@/lib/control/db";
import type { DocKind } from "@/lib/control/db";


const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[-:T]/g, "");
const json = (name: string, data: unknown) =>
  new Response(JSON.stringify(data, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="${name}-${stamp()}.json"` },
  });
const csvCell = (v: unknown) => {
  const t = v == null ? "" : String(v);
  return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

// GET /api/export/{services|quotations|all|documents}?kind=TAX_INVOICE&q=...
export async function GET(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const denied = await controlApiDenied("view");
  if (denied) return denied;
  const { name } = await params;
  const url = new URL(req.url);

  if (name === "services") {
    const rows = await prisma.serviceReport.findMany({ orderBy: { number: "asc" }, include: { customer: { select: { code: true } }, quotation: { select: { number: true } }, files: { select: { name: true, webUrl: true, driveItemId: true } } } });
    return json("service-reports", {
      version: 1,
      serviceReports: rows.map((r) => ({
        number: r.number, date: iso(r.date), customerCode: r.customer.code, quotationNumber: r.quotation?.number ?? null, jobTitle: r.jobTitle,
        partNo: r.partNo, serialNo: r.serialNo, problem: r.problem, warranty: r.warranty, warrantyUntil: iso(r.warrantyUntil), files: r.files,
      })),
    });
  }

  if (name === "quotations") {
    const rows = await prisma.quotation.findMany({ orderBy: { number: "asc" }, include: { customer: { select: { code: true, name: true } }, items: { orderBy: { lineNo: "asc" } } } });
    return json("quotations", { version: 1, quotations: rows });
  }

  if (name === "all") {
    const [customers, suppliers, products, quotations, quotationItems, serviceReports, jobs, documents, documentItems, journalEntries, journalLines, files] = await Promise.all([
      prisma.customer.findMany(), prisma.supplier.findMany(), prisma.product.findMany(), prisma.quotation.findMany(), prisma.quotationItem.findMany(),
      prisma.serviceReport.findMany(), prisma.job.findMany(), prisma.document.findMany(), prisma.documentItem.findMany(),
      prisma.journalEntry.findMany(), prisma.journalLine.findMany(), prisma.file.findMany(),
    ]);
    return json("company-control-backup", {
      version: 1, exportedAt: new Date().toISOString(),
      data: { customers, suppliers, products, quotations, quotationItems, serviceReports, jobs, documents, documentItems, journalEntries, journalLines, files },
    });
  }

  if (name === "documents") {
    const kind = url.searchParams.get("kind") as DocKind | null;
    if (!kind) return Response.json({ error: "missing kind" }, { status: 400 });
    const ids = url.searchParams.getAll("ids").flatMap((x) => x.split(",")).filter(Boolean);
    const rows = await prisma.document.findMany({ where: { kind, ...(ids?.length ? { id: { in: ids } } : {}) }, orderBy: [{ date: "desc" }, { number: "desc" }] });
    const head = ["วันที่", "เลขที่เอกสาร", "อ้างอิง", "ชื่อ", "หมวดหมู่", "ครบกำหนด", "ยอดก่อน VAT", "VAT", "ยอดรวม", "สถานะ"];
    const lines = rows.map((r) => [iso(r.date), r.number, r.refs, r.partyName, r.category, iso(r.dueDate), r.subtotal, r.vat, r.total, r.status].map(csvCell).join(","));
    return new Response("﻿" + [head.join(","), ...lines].join("\n"), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${kind.toLowerCase()}-${stamp()}.csv"` },
    });
  }

  return Response.json({ error: "not found" }, { status: 404 });
}
