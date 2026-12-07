-- ระบบควบคุมบริษัท (/control-company) ย้ายมาจาก Absolute-Design-control
-- ตาราง cc_* / enum cc_* (รวม migration 0_init + customer_note_postal + customer_logo_file ของต้นทาง)

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "cc_discount_type" AS ENUM ('AMOUNT', 'PERCENT');

-- CreateEnum
CREATE TYPE "cc_quotation_status" AS ENUM ('DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "cc_warranty_status" AS ENUM ('UNKNOWN', 'IN_WARRANTY', 'EXPIRED');

-- CreateEnum
CREATE TYPE "cc_job_status" AS ENUM ('WAITING_PO', 'PO_RECEIVED', 'IN_PROGRESS', 'DELIVERED', 'CUSTOMER_SIGNED', 'CLOSED');

-- CreateEnum
CREATE TYPE "cc_doc_kind" AS ENUM ('BILLING', 'TAX_INVOICE', 'RECEIPT', 'CASH_SALE', 'CREDIT_NOTE', 'DEBIT_NOTE', 'PURCHASE_ORDER', 'RECEIVING', 'EXPENSE', 'WHT', 'PAYMENT_VOUCHER');

-- CreateEnum
CREATE TYPE "cc_doc_status" AS ENUM ('DRAFT', 'PENDING', 'AWAITING_APPROVAL', 'APPROVED', 'RECEIPT_ISSUED', 'PAID', 'RECEIVED', 'ISSUED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "cc_doc_source" AS ENUM ('COMPANY_CONTROL', 'FLOWACCOUNT');

-- CreateEnum
CREATE TYPE "cc_journal_book" AS ENUM ('GENERAL', 'PURCHASE', 'SALES', 'PAYMENT', 'RECEIPT');

-- CreateTable
CREATE TABLE "cc_users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cc_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cc_customers" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "taxId" TEXT,
    "branch" TEXT,
    "address" TEXT,
    "creditDays" INTEGER,
    "billingCycle" TEXT,
    "chequeCycle" TEXT,
    "whtRate" DECIMAL(5,2),
    "contactName" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "logoUrl" TEXT,
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cc_customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cc_suppliers" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "taxId" TEXT,
    "address" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cc_suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cc_products" (
    "id" TEXT NOT NULL,
    "partNo" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "stockQty" INTEGER,
    "stockNote" TEXT,
    "reservedQty" INTEGER NOT NULL DEFAULT 0,
    "condition" TEXT,
    "refCost" DECIMAL(14,2),
    "refCostNote" TEXT,
    "lastQuotedPrice" DECIMAL(14,2),
    "supplierId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cc_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cc_quotations" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "yearBE" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "seq" INTEGER NOT NULL,
    "revise" INTEGER NOT NULL DEFAULT 0,
    "date" DATE NOT NULL,
    "customerId" TEXT,
    "validity" TEXT,
    "paymentTerm" TEXT,
    "discountType" "cc_discount_type" NOT NULL DEFAULT 'AMOUNT',
    "discountValue" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "whtRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "subtotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "discount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "beforeVat" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "vat" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "wht" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "net" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "status" "cc_quotation_status" NOT NULL DEFAULT 'DRAFT',
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cc_quotations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cc_quotation_items" (
    "id" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "lineNo" INTEGER NOT NULL,
    "detail" TEXT NOT NULL,
    "workType" TEXT,
    "qty" DECIMAL(14,2) NOT NULL,
    "unit" TEXT,
    "unitPrice" DECIMAL(14,2) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "unitCost" DECIMAL(14,2),
    "productId" TEXT,

    CONSTRAINT "cc_quotation_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cc_service_reports" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "customerId" TEXT NOT NULL,
    "quotationId" TEXT,
    "jobTitle" TEXT NOT NULL,
    "partNo" TEXT,
    "serialNo" TEXT,
    "problem" TEXT,
    "warranty" "cc_warranty_status" NOT NULL DEFAULT 'UNKNOWN',
    "warrantyUntil" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cc_service_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cc_jobs" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "quotationId" TEXT,
    "poNumber" TEXT,
    "poDate" DATE,
    "shipDate" DATE,
    "deliveredAt" DATE,
    "amount" DECIMAL(14,2),
    "status" "cc_job_status" NOT NULL DEFAULT 'WAITING_PO',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cc_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cc_documents" (
    "id" TEXT NOT NULL,
    "kind" "cc_doc_kind" NOT NULL,
    "number" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "dueDate" DATE,
    "customerId" TEXT,
    "supplierId" TEXT,
    "partyName" TEXT NOT NULL,
    "category" TEXT,
    "refs" TEXT,
    "jobId" TEXT,
    "subtotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "vat" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "status" "cc_doc_status" NOT NULL DEFAULT 'PENDING',
    "paidAt" DATE,
    "source" "cc_doc_source" NOT NULL DEFAULT 'COMPANY_CONTROL',
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cc_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cc_document_items" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "lineNo" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "qty" DECIMAL(14,2) NOT NULL,
    "unitPrice" DECIMAL(14,2) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "productId" TEXT,

    CONSTRAINT "cc_document_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cc_journal_entries" (
    "id" TEXT NOT NULL,
    "book" "cc_journal_book" NOT NULL,
    "number" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "description" TEXT NOT NULL,
    "reference" TEXT,
    "amount" DECIMAL(14,2) NOT NULL,
    "status" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cc_journal_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cc_journal_lines" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "accountCode" TEXT NOT NULL,
    "accountName" TEXT NOT NULL,
    "debit" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "credit" DECIMAL(14,2) NOT NULL DEFAULT 0,

    CONSTRAINT "cc_journal_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cc_files" (
    "id" TEXT NOT NULL,
    "driveItemId" TEXT NOT NULL,
    "driveId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mimeType" TEXT,
    "size" BIGINT,
    "webUrl" TEXT,
    "spModifiedAt" TIMESTAMP(3),
    "uploadedById" TEXT,
    "serviceReportId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cc_files_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cc_users_email_key" ON "cc_users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "cc_customers_code_key" ON "cc_customers"("code");

-- CreateIndex
CREATE INDEX "cc_customers_name_idx" ON "cc_customers"("name");

-- CreateIndex
CREATE UNIQUE INDEX "cc_suppliers_code_key" ON "cc_suppliers"("code");

-- CreateIndex
CREATE INDEX "cc_suppliers_name_idx" ON "cc_suppliers"("name");

-- CreateIndex
CREATE UNIQUE INDEX "cc_products_partNo_key" ON "cc_products"("partNo");

-- CreateIndex
CREATE UNIQUE INDEX "cc_quotations_number_key" ON "cc_quotations"("number");

-- CreateIndex
CREATE INDEX "cc_quotations_date_idx" ON "cc_quotations"("date");

-- CreateIndex
CREATE UNIQUE INDEX "cc_quotations_yearBE_month_seq_revise_key" ON "cc_quotations"("yearBE", "month", "seq", "revise");

-- CreateIndex
CREATE INDEX "cc_quotation_items_quotationId_idx" ON "cc_quotation_items"("quotationId");

-- CreateIndex
CREATE UNIQUE INDEX "cc_service_reports_number_key" ON "cc_service_reports"("number");

-- CreateIndex
CREATE INDEX "cc_service_reports_date_idx" ON "cc_service_reports"("date");

-- CreateIndex
CREATE INDEX "cc_jobs_status_idx" ON "cc_jobs"("status");

-- CreateIndex
CREATE UNIQUE INDEX "cc_documents_number_key" ON "cc_documents"("number");

-- CreateIndex
CREATE INDEX "cc_documents_kind_date_idx" ON "cc_documents"("kind", "date");

-- CreateIndex
CREATE INDEX "cc_documents_status_idx" ON "cc_documents"("status");

-- CreateIndex
CREATE INDEX "cc_document_items_documentId_idx" ON "cc_document_items"("documentId");

-- CreateIndex
CREATE UNIQUE INDEX "cc_journal_entries_number_key" ON "cc_journal_entries"("number");

-- CreateIndex
CREATE INDEX "cc_journal_entries_book_date_idx" ON "cc_journal_entries"("book", "date");

-- CreateIndex
CREATE UNIQUE INDEX "cc_files_driveItemId_key" ON "cc_files"("driveItemId");

-- CreateIndex
CREATE INDEX "cc_files_driveId_idx" ON "cc_files"("driveId");

-- AddForeignKey
ALTER TABLE "cc_products" ADD CONSTRAINT "cc_products_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "cc_suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cc_quotations" ADD CONSTRAINT "cc_quotations_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "cc_customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cc_quotations" ADD CONSTRAINT "cc_quotations_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "cc_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cc_quotation_items" ADD CONSTRAINT "cc_quotation_items_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "cc_quotations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cc_quotation_items" ADD CONSTRAINT "cc_quotation_items_productId_fkey" FOREIGN KEY ("productId") REFERENCES "cc_products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cc_service_reports" ADD CONSTRAINT "cc_service_reports_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "cc_customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cc_service_reports" ADD CONSTRAINT "cc_service_reports_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "cc_quotations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cc_jobs" ADD CONSTRAINT "cc_jobs_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "cc_customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cc_jobs" ADD CONSTRAINT "cc_jobs_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "cc_quotations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cc_documents" ADD CONSTRAINT "cc_documents_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "cc_customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cc_documents" ADD CONSTRAINT "cc_documents_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "cc_suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cc_documents" ADD CONSTRAINT "cc_documents_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "cc_jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cc_document_items" ADD CONSTRAINT "cc_document_items_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "cc_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cc_document_items" ADD CONSTRAINT "cc_document_items_productId_fkey" FOREIGN KEY ("productId") REFERENCES "cc_products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cc_journal_lines" ADD CONSTRAINT "cc_journal_lines_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "cc_journal_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cc_files" ADD CONSTRAINT "cc_files_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "cc_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cc_files" ADD CONSTRAINT "cc_files_serviceReportId_fkey" FOREIGN KEY ("serviceReportId") REFERENCES "cc_service_reports"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- AlterTable: เพิ่มรหัสไปรษณีย์และหมายเหตุของลูกค้า (ตามฟอร์มต้นฉบับ)
ALTER TABLE "cc_customers" ADD COLUMN "postalCode" TEXT;
ALTER TABLE "cc_customers" ADD COLUMN "note" TEXT;

-- AlterTable: โลโก้ลูกค้าเก็บเป็นไฟล์ใน SharePoint — เก็บ id ของไฟล์ไว้ที่ลูกค้า
ALTER TABLE "cc_customers" ADD COLUMN "logoDriveItemId" TEXT;
