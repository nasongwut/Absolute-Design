// ข้อมูลตัวอย่างของระบบควบคุมบริษัท (/control-company) สำหรับ dev — แต่งขึ้น ไม่ใช่ข้อมูลจริง · รันซ้ำได้ (upsert)
//   npm run db:seed:control   (ใช้ .env.dev + --allow-destructive; ฐานข้อมูลต้องชื่อ *_dev / *_test)
// ย้ายมาจาก Absolute-Design-control/prisma/seed.mjs: ตาราง cc_* · ไฟล์ตัวอย่างเก็บในตาราง media (ไม่ใช้โฟลเดอร์จำลองบนเครื่อง)
// สคริปต์นี้ "ลบ" งาน (cc_jobs) และสมุดรายวัน (cc_journal_entries) ทั้งหมดก่อนใส่ข้อมูลตัวอย่าง จึงมีด่านกันรันผิดฐานข้อมูล:
//   1) ห้ามรันเมื่อ NODE_ENV=production
//   2) ต้องยืนยันว่ายอมให้ลบข้อมูล: ALLOW_DESTRUCTIVE_SEED=1 หรือ --allow-destructive (npm run db:seed:control ส่งให้ — ใช้กับ .env.dev เท่านั้น)
//   3) ชื่อฐานข้อมูลต้องลงท้าย _dev หรือ _test (เช่น absolute_dev) — ฐานข้อมูลจริงบนเซิร์ฟเวอร์ก็เป็น 127.0.0.1 จึงเช็ก host อย่างเดียวไม่พอ
//   4) ไม่รันกับฐานข้อมูลนอกเครื่อง (เช่น Neon) เว้นแต่ตั้ง ALLOW_SEED_REMOTE=1
import { PrismaPg } from "@prisma/adapter-pg";
import path from "node:path";
import { PrismaClient } from "../generated/prisma/client";

const fail = (msg) => {
  console.error(`✘ ${msg}`);
  process.exit(1);
};

if (process.env.NODE_ENV === "production") fail("seed ระบบควบคุมบริษัทใช้เฉพาะ dev เท่านั้น (NODE_ENV=production)");

if (process.env.ALLOW_DESTRUCTIVE_SEED !== "1" && !process.argv.includes("--allow-destructive"))
  fail("สคริปต์นี้ลบงานและสมุดรายวันทั้งหมดในฐานข้อมูล — ถ้าแน่ใจว่าเป็นฐานข้อมูล dev ให้รัน npm run db:seed:control (หรือตั้ง ALLOW_DESTRUCTIVE_SEED=1)");

const url = process.env.DATABASE_URL ?? "";
let host = "";
let dbName = "";
try {
  const u = new URL(url);
  host = u.hostname;
  dbName = decodeURIComponent(u.pathname.replace(/^\/+/, ""));
} catch { /* ไม่ใช่ URL */ }
if (!/[_-](dev|test)$/i.test(dbName))
  fail(`ชื่อฐานข้อมูล "${dbName || "ไม่ทราบ"}" ไม่ได้ลงท้าย _dev หรือ _test — ไม่ใส่ข้อมูลตัวอย่าง (กันลบข้อมูลจริง)`);
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(host) && process.env.ALLOW_SEED_REMOTE !== "1")
  fail(`ไม่ใส่ข้อมูลตัวอย่างลงฐานข้อมูลนอกเครื่อง (${host || "ไม่ทราบ"}) — ถ้าแน่ใจว่าเป็นฐานข้อมูล dev ให้ตั้ง ALLOW_SEED_REMOTE=1`);
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
// ชื่อเดิมของต้นทาง → model Cc* (ตาราง cc_*)
const prisma = {
  user: db.ccUser, customer: db.ccCustomer, supplier: db.ccSupplier, product: db.ccProduct,
  quotation: db.ccQuotation, quotationItem: db.ccQuotationItem, serviceReport: db.ccServiceReport, job: db.ccJob,
  document: db.ccDocument, documentItem: db.ccDocumentItem, journalEntry: db.ccJournalEntry, journalLine: db.ccJournalLine,
  file: db.ccFile, $disconnect: () => db.$disconnect(),
};
const d = (s) => new Date(`${s}T00:00:00Z`);
const r2 = (n) => Math.round(n * 100) / 100;

// ---------------------------------------------------------------- users
const users = [
  { email: process.env.DEV_USER_EMAIL || "dev@localhost", name: process.env.DEV_USER_NAME || "Dev User" },
  { email: "somchai@example.com", name: "สมชาย ใจดี" },
  { email: "suda@example.com", name: "สุดา รักงาน" },
];

// ---------------------------------------------------------------- customers
const customerNames = [
  "บริษัท ตัวอย่างอุตสาหกรรม จำกัด (สำนักงานใหญ่)", "บริษัท สยามตัวอย่าง เทคโนโลยี จำกัด", "ห้างหุ้นส่วนจำกัด ตัวอย่าง เอ็นจิเนียริ่ง",
  "Sample Precision Co., Ltd. (Head Office)", "บริษัท ไทยตัวอย่าง แมชชีนเนอรี่ จำกัด", "Demo Manufacturing (Thailand) Co., Ltd.",
  "บริษัท ตัวอย่างพลาสติก จำกัด (สำนักงานใหญ่)", "บริษัท เดโม่ ออโตเมชั่น จำกัด (สำนักงานใหญ่)", "Example Steel Public Company Limited",
  "บริษัท ตัวอย่างฟู้ด จำกัด", "บริษัท ทดสอบ อิเล็กทริก จำกัด", "Mock Industrial Supply Co., Ltd.",
];
const customers = customerNames.map((name, i) => ({
  code: `C${String(i + 1).padStart(3, "0")}`,
  name,
  creditDays: [null, 30, null, 60, 30, 0, null, 30, 90, null, 30, null][i],
  billingCycle: i % 3 === 1 ? "25-30" : null,
  chequeCycle: i % 3 === 1 ? "10-15" : null,
  whtRate: i % 4 === 1 ? 3 : null,
  taxId: `0105${String(550000000 + i * 1234567).slice(0, 9)}`,
  address: `${10 + i}/${i + 2} หมู่ ${i + 1} ตำบลตัวอย่าง อำเภอเมือง จังหวัดชลบุรี 20000`,
  contactName: i % 2 ? "คุณตัวอย่าง" : null,
  phone: i % 2 ? `08${i % 10}-000-000${i % 10}` : null,
  email: i % 2 ? `contact${i}@example.com` : null,
}));

const suppliers = [
  { code: "S001", name: "บริษัท ตัวอย่างซัพพลาย จำกัด" },
  { code: "S002", name: "บริษัท เดโม่ อินดัสเทรียล เซอร์วิส จำกัด" },
  { code: "S003", name: "ห้างหุ้นส่วนจำกัด ตัวอย่าง เอ็นจิเนียริ่ง" },
  { code: "S004", name: "Sample Supply (Thailand) Co., Ltd." },
  { code: "S005", name: "นาย ตัวอย่าง ใจดี" },
  { code: "S006", name: "กรมสรรพากร" },
];

const products = [
  { partNo: "SV-2042-5AF71-1EA5", description: "Servo motor 0.82 kW, 3 Nm, 3000 rpm; encoder, keyed shaft, no brake.", stockQty: null, stockNote: null, refCost: 78000, condition: null, sup: "S004", refNote: "New" },
  { partNo: "SV-7060-5AF71-1DG3", description: "Servo motor 1.48 kW, 6 Nm, 3000 rpm; encoder, no holding brake, IP64.", stockQty: null, stockNote: "รอยืนยันจำนวน" },
  { partNo: "SV-7060-5AF71-1DH3", description: "Servo motor 1.48 kW, 6 Nm, 3000 rpm; encoder, holding brake, IP64.", stockQty: null, stockNote: "รอยืนยันจำนวน" },
  { partNo: "SV-5062-0AC21-0AH0", description: "Servo motor 6 Nm, with holding brake.", stockQty: null, refNote: "หลายราคา" },
  { partNo: "SD-2200-18A", description: "Servo Drive Double Module 18A/18A", stockQty: 2, condition: "New", refCost: 52000, sup: "S001", lastQuoted: 64500 },
  { partNo: "SD-1100-18A", description: "Servo Drive Single Module 18A", stockQty: 1, condition: "Refurbished", refCost: 31000, sup: "S001", lastQuoted: 42800 },
  { partNo: "INV-7K5", description: "ชุดควบคุม Inverter 7.5kW", stockQty: 3, condition: "New", refCost: 18500, sup: "S002", lastQuoted: 24900 },
  { partNo: "CBL-4X2.5", description: "สายไฟอุตสาหกรรม 4x2.5 sq.mm (ม้วน 100 ม.)", stockQty: 12, condition: "New", refCost: 3900, sup: "S002", lastQuoted: 5200 },
];

// ---------------------------------------------------------------- quotations (QT{yy}{mm} - {seq})
const quotations = [
  { yearBE: 2569, month: 11, seq: 3, date: "2026-11-25", c: 0, wht: 0, items: [["**ชุดควบคุมความเร็วมอเตอร์ Variable Speed Controller**", "ขายสินค้า", 1, "Set", 148000]] },
  { yearBE: 2569, month: 11, seq: 2, date: "2026-11-25", c: 3, wht: 3, items: [["**ปรับปรุงชิ้นส่วนเครื่อง Extruder**", "งานบริการ", 1, "Lot", 58000]] },
  { yearBE: 2569, month: 11, seq: 1, date: "2026-11-25", c: 3, wht: 0, items: [["1. **Servo motor รุ่น SV-200** 1Ea.", "ขายสินค้า", 4, "Ea.", 88000]] },
  { yearBE: 2569, month: 10, seq: 4, revise: 1, date: "2026-10-03", c: 3, wht: 0, items: [["UPS Model : Online UPS 3kVA", "ขายสินค้า", 1, "Ea.", 20500]] },
  { yearBE: 2569, month: 10, seq: 13, revise: 1, date: "2026-10-08", c: 0, wht: 0, items: [["Servo Drive Single Module 18A", "ขายสินค้า", 1, "Ea.", 76200]] },
  { yearBE: 2569, month: 10, seq: 15, date: "2026-10-12", c: 7, wht: 0, items: [["Repair : Servo Drive Double Module 18A/18A", "งานซ่อม", 1, "Ea.", 38500], ["Repair : Servo Drive Single Module 18A", "งานซ่อม", 1, "Ea.", 26500]] },
  { yearBE: 2569, month: 10, seq: 17, date: "2026-10-20", c: 6, wht: 0, items: [["1. Control panel switch", "ขายสินค้า", 1, "Set", 15000]] },
];
const qtNumber = (q) => `QT${String(q.yearBE).slice(2)}${String(q.month).padStart(2, "0")} - ${String(q.seq).padStart(3, "0")}${q.revise ? ` - R${String(q.revise).padStart(2, "0")}` : ""}`;

// ---------------------------------------------------------------- documents
const monthsIncome = [310000, 272000, 268000, 121000, 196000, 370000, 795000, 61000, 880000, 160000, 251000];
const monthsExpense = [395000, 128000, 362000, 151000, 160000, 205000, 462000, 266000, 404000, 272000, 10000];
const productLines = ["ติดตั้งระบบลำเลียงอัตโนมัติ", "Servo Drive Module 30A สำหรับเครื่องตัด", "ชุดควบคุม Inverter 7.5kW", "งานซ่อมบำรุงเครื่องอัดขึ้นรูป", "PLC Controller พร้อมโปรแกรม", "ปรับปรุงโครงสร้างแท่นทดสอบ", "Encoder Module รุ่น E-200", "ตู้ควบคุมไฟฟ้า MDB", "สายไฟอุตสาหกรรม 4x2.5 sq.mm", "งานติดตั้งระบบไฟฟ้า", "อะไหล่เครื่องจักรทั่วไป"];
const expenseCats = ["ค่าจ้าง/บริการ", "ซื้อสินค้าไว้ขาย", "ซื้อของ/วัสดุไว้ให้บริการ", "ภาษีและทะเบียน", "ค่าใช้จ่ายทั่วไป", "ค่าเดินทางและที่พัก", "ค่าน้ำมัน/แก๊ส/รถยนต์"];

function buildDocuments() {
  const docs = [];
  for (let m = 1; m <= 11; m++) {
    const mm = String(m).padStart(2, "0");
    // ขาย: แบ่งรายได้ของเดือนเป็น 2 ใบกำกับภาษี
    [0.6, 0.4].forEach((share, k) => {
      const total = r2(monthsIncome[m - 1] * share);
      if (!total) return;
      const n = String(k + 1).padStart(4, "0");
      const c = (m + k) % customers.length;
      const date = `2026-${mm}-${String(5 + k * 12).padStart(2, "0")}`;
      const paid = m < 9 || (m === 10 && k === 0);
      const sub = r2(total / 1.07);
      const lines = [[productLines[(m + k) % productLines.length], r2(sub * 0.7)], [productLines[(m * 2 + k) % productLines.length], r2(sub - r2(sub * 0.7))]];
      docs.push({ kind: "TAX_INVOICE", number: `INV2026${mm}${n}`, date, dueDate: `2026-${mm}-28`, c, total, sub, status: paid ? "RECEIPT_ISSUED" : "PENDING", lines, refs: paid ? `RE2026${mm}${n}` : null });
      docs.push({ kind: "BILLING", number: `BL2026${mm}${n}`, date, dueDate: `2026-${mm}-28`, c, total, sub, status: paid ? "RECEIPT_ISSUED" : "PENDING", refs: `INV2026${mm}${n}${paid ? ` / RE2026${mm}${n}` : ""}` });
      if (paid) docs.push({ kind: "RECEIPT", number: `RE2026${mm}${n}`, date, c, total, sub, status: "PAID", refs: `INV2026${mm}${n}`, paidAt: `2026-${mm}-25` });
    });
    // ค่าใช้จ่าย: 3 ใบต่อเดือน
    [0.5, 0.3, 0.2].forEach((share, k) => {
      const total = r2(monthsExpense[m - 1] * share);
      if (!total) return;
      const n = String(k + 1).padStart(4, "0");
      const s = [4, 0, 5][k];
      const paid = !(m === 11 || (m === 10 && k === 2));
      docs.push({ kind: "EXPENSE", number: `EXP2026${mm}${n}`, date: `2026-${mm}-${String(8 + k * 7).padStart(2, "0")}`, s, total, sub: r2(total / 1.07), category: expenseCats[(m + k) % expenseCats.length], status: paid ? "PAID" : "PENDING", paidAt: paid ? `2026-${mm}-27` : null });
    });
    // ใบสั่งซื้อ: เดือนละ 1 ใบ (ตั้งแต่ ก.ค.)
    if (m >= 7) {
      const total = r2(30000 + m * 4321.5);
      docs.push({ kind: "PURCHASE_ORDER", number: `PO2026${mm}0001`, date: `2026-${mm}-15`, dueDate: `2026-${mm}-28`, s: m % 3, total, sub: r2(total / 1.07), status: m % 2 ? "APPROVED" : "AWAITING_APPROVAL" });
    }
  }
  docs.push({ kind: "RECEIVING", number: "RI2026100001", date: "2026-10-20", s: 1, total: 47936, sub: 44800, status: "RECEIVED", refs: "PO2026100001" });
  docs.push({ kind: "WHT", number: "WT2026100001", date: "2026-10-15", s: 4, total: 13900, sub: 13900, status: "ISSUED" });
  docs.push({ kind: "CREDIT_NOTE", number: "CN2026090001", date: "2026-09-20", c: 1, total: 5350, sub: 5000, status: "APPROVED", refs: "INV2026090001" });
  return docs;
}

// ---------------------------------------------------------------- main
async function main() {
  for (const u of users) await prisma.user.upsert({ where: { email: u.email }, create: u, update: { name: u.name } });

  const cust = [];
  for (const c of customers) cust.push(await prisma.customer.upsert({ where: { code: c.code }, create: c, update: c }));
  const sup = {};
  for (const s of suppliers) sup[s.code] = await prisma.supplier.upsert({ where: { code: s.code }, create: s, update: s });

  for (const p of products) {
    const data = {
      partNo: p.partNo, description: p.description, stockQty: p.stockQty ?? null, stockNote: p.stockNote ?? null,
      condition: p.condition ?? null, refCost: p.refCost ?? null, refCostNote: p.refNote ?? null, lastQuotedPrice: p.lastQuoted ?? null,
      supplierId: p.sup ? sup[p.sup].id : null,
    };
    await prisma.product.upsert({ where: { partNo: p.partNo }, create: data, update: data });
  }

  const qts = {};
  for (const q of quotations) {
    const number = qtNumber(q);
    const subtotal = q.items.reduce((s, [, , qty, , price]) => s + qty * price, 0);
    const vat = r2(subtotal * 0.07);
    const total = r2(subtotal + vat);
    const wht = r2((subtotal * q.wht) / 100);
    const data = {
      number, yearBE: q.yearBE, month: q.month, seq: q.seq, revise: q.revise ?? 0, date: d(q.date), customerId: cust[q.c].id,
      validity: "30 วัน", paymentTerm: "เครดิต 30 วัน", whtRate: q.wht, subtotal, discount: 0, beforeVat: subtotal, vat, total, wht, net: r2(total - wht), status: "SENT",
    };
    const saved = await prisma.quotation.upsert({ where: { number }, create: data, update: data });
    await prisma.quotationItem.deleteMany({ where: { quotationId: saved.id } });
    await prisma.quotationItem.createMany({
      data: q.items.map(([detail, workType, qty, unit, unitPrice], i) => ({ quotationId: saved.id, lineNo: i + 1, detail, workType, qty, unit, unitPrice, amount: qty * unitPrice })),
    });
    qts[`${q.month}-${q.seq}`] = saved;
  }

  const services = [
    { number: "SR202611-003", date: "2026-11-23", c: 7, q: null, jobTitle: "Inspection Servo Drive Double Module 18A/18A", partNo: "SD-2200-18A", serialNo: "T-X00001", problem: "Drive fault", warranty: "UNKNOWN" },
    { number: "SR202611-002", date: "2026-11-17", c: 7, q: "10-15", jobTitle: "Repair : Servo Drive Double Module 18A/18A", partNo: "SD-2200-18B", serialNo: "T-X00002", problem: "Drive fault : Servo Drive Double Module 18A/18A", warranty: "IN_WARRANTY", until: "2027-05-17" },
    { number: "SR202611-001", date: "2026-11-17", c: 7, q: "10-15", jobTitle: "Repair : Servo Drive Single Module 18A", partNo: "SD-1100-18A", serialNo: "T-X00003", problem: "Drive fault : Servo Drive Single Module 18A", warranty: "IN_WARRANTY", until: "2027-05-17" },
  ];
  for (const s of services) {
    const data = {
      number: s.number, date: d(s.date), customerId: cust[s.c].id, quotationId: s.q ? qts[s.q].id : null, jobTitle: s.jobTitle,
      partNo: s.partNo, serialNo: s.serialNo, problem: s.problem, warranty: s.warranty, warrantyUntil: s.until ? d(s.until) : null,
    };
    await prisma.serviceReport.upsert({ where: { number: s.number }, create: data, update: data });
  }

  const jobs = [
    { title: "UPS Model : Online UPS 3kVA 1pc. @21,900.-", c: 3, q: "10-4", po: "POQ012345", ship: "2026-10-14", delivered: "2026-10-12", amount: 20500, status: "CUSTOMER_SIGNED" },
    { title: "Servo Drive Single Module 18A 1Ea. @84,500.-", c: 0, q: "10-13", po: "PO69100111", ship: null, delivered: "2026-10-21", amount: 76200, status: "CUSTOMER_SIGNED" },
    { title: "1. Control panel switch 1Set @15,000.-", c: 6, q: "10-17", po: null, ship: "2026-10-27", delivered: null, amount: 15000, status: "CUSTOMER_SIGNED" },
    { title: "Variable Speed Controller 1Set", c: 0, q: "11-3", po: null, ship: null, delivered: null, amount: 148000, status: "WAITING_PO" },
  ];
  await prisma.job.deleteMany({});
  for (const j of jobs) {
    await prisma.job.create({
      data: {
        title: j.title, customerId: cust[j.c].id, quotationId: qts[j.q].id, poNumber: j.po, shipDate: j.ship ? d(j.ship) : null,
        deliveredAt: j.delivered ? d(j.delivered) : null, amount: j.amount, status: j.status,
      },
    });
  }

  const supList = Object.values(sup);
  for (const x of buildDocuments()) {
    const party = x.c != null ? cust[x.c] : supList[x.s];
    const data = {
      kind: x.kind, number: x.number, date: d(x.date), dueDate: x.dueDate ? d(x.dueDate) : null,
      customerId: x.c != null ? party.id : null, supplierId: x.s != null ? party.id : null,
      partyName: party.name.replace(/ \(สำนักงานใหญ่\)| \(Head Office\)/, ""),
      category: x.category ?? null, refs: x.refs ?? null, subtotal: x.sub, vat: r2(x.total - x.sub), total: x.total,
      status: x.status, paidAt: x.paidAt ? d(x.paidAt) : null, source: "COMPANY_CONTROL",
    };
    const doc = await prisma.document.upsert({ where: { number: x.number }, create: data, update: data });
    if (x.lines) {
      await prisma.documentItem.deleteMany({ where: { documentId: doc.id } });
      await prisma.documentItem.createMany({ data: x.lines.map(([description, amount], i) => ({ documentId: doc.id, lineNo: i + 1, description, qty: 1, unitPrice: amount, amount })) });
    }
  }

  // สมุดรายวัน: สร้างจากใบกำกับภาษี / ใบเสร็จ / ค่าใช้จ่าย
  await prisma.journalEntry.deleteMany({});
  const docsForJournal = await prisma.document.findMany({ where: { kind: { in: ["TAX_INVOICE", "RECEIPT", "EXPENSE"] }, status: { not: "CANCELLED" } }, orderBy: { date: "asc" } });
  let jv = 0;
  for (const x of docsForJournal) {
    const sub = Number(x.subtotal), vat = Number(x.vat), tot = Number(x.total);
    const def = x.kind === "TAX_INVOICE"
      ? { book: "SALES", lines: [["1130", "ลูกหนี้การค้า", tot, 0], ["4100", "รายได้จากการขายและบริการ", 0, sub], ["2150", "ภาษีขาย", 0, vat]] }
      : x.kind === "RECEIPT"
        ? { book: "RECEIPT", lines: [["1112", "เงินฝากธนาคาร", tot, 0], ["1130", "ลูกหนี้การค้า", 0, tot]] }
        : { book: x.status === "PAID" ? "PAYMENT" : "PURCHASE", lines: [["5100", x.category ?? "ค่าใช้จ่าย", sub, 0], ["1160", "ภาษีซื้อ", vat, 0], [x.status === "PAID" ? "1112" : "2120", x.status === "PAID" ? "เงินฝากธนาคาร" : "เจ้าหนี้การค้า", 0, tot]] };
    jv++;
    await prisma.journalEntry.create({
      data: {
        book: def.book, number: `JV${x.date.toISOString().slice(0, 7).replace("-", "")}${String(jv).padStart(4, "0")}`, date: x.date,
        description: `${x.partyName}`, reference: x.number, amount: tot, status: "ผ่านรายการแล้ว",
        lines: { create: def.lines.filter((l) => l[2] || l[3]).map(([accountCode, accountName, debit, credit]) => ({ accountCode, accountName, debit, credit })) },
      },
    });
  }

  // ไฟล์ตัวอย่าง (ให้หน้าไฟล์และดาวน์โหลดทดสอบได้)
  const ROOT = ""; // โฟลเดอร์หลักตั้งที่หลังบ้าน › เชื่อมต่อ Microsoft (ไฟล์ตัวอย่างเก็บในฐานข้อมูล)
  const files = [
    ["README.txt", "โฟลเดอร์นี้คือ SharePoint จำลองสำหรับ dev\n"],
    ["Reports/รายงานยอดขาย-Q3-2026.csv", "เดือน,ยอดขาย(บาท)\nกรกฎาคม,795000\nสิงหาคม,61000\nกันยายน,880000\n"],
    ["Uploads/ใบเสนอราคา-ตัวอย่าง.txt", "ใบเสนอราคาตัวอย่าง\n"],
  ];
  for (const [rel0, body] of files) {
    const rel = [ROOT, rel0].filter(Boolean).join("/");
    // เก็บตัวไฟล์ในตาราง media (เหมือนตอนยังไม่เชื่อมต่อ SharePoint) — id = "media_<id>"
    const existing = await prisma.file.findFirst({ where: { name: path.basename(rel), driveId: "media" } });
    if (existing) continue;
    const m = await db.media.create({ data: { name: rel, isPublic: false, mime: "text/plain", size: Buffer.byteLength(body), data: Buffer.from(body) } });
    const id = `media_${m.id}`;
    const data = { driveId: "media", name: path.basename(rel), mimeType: "text/plain", size: BigInt(Buffer.byteLength(body)), spModifiedAt: new Date() };
    await prisma.file.upsert({ where: { driveItemId: id }, create: { driveItemId: id, ...data }, update: data });
  }

  // ข้อมูลสินค้าชุดเดียวกับสินค้าบนเว็บ (prisma/sql/unify-products.sql — รันซ้ำได้)
  await unifyProducts();

  const counts = await Promise.all([prisma.customer.count(), prisma.quotation.count(), prisma.document.count(), prisma.product.count(), prisma.journalEntry.count()]);
  console.log(`🌱 seed เสร็จ: ลูกค้า ${counts[0]} · ใบเสนอราคา ${counts[1]} · เอกสาร ${counts[2]} · สินค้า ${counts[3]} · สมุดรายวัน ${counts[4]}`);
}

async function unifyProducts() {
  const sql = await import("node:fs").then((fs) => fs.readFileSync(`${process.cwd()}/prisma/sql/unify-products.sql`, "utf8"));
  for (const stmt of sql.split(/;\s*\n/).map((x) => x.replace(/^\s*--.*$/gm, "").trim()).filter(Boolean)) await db.$executeRawUnsafe(stmt);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
