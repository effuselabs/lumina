-- CreateEnum
CREATE TYPE "SaleLineKind" AS ENUM ('SERVICE', 'PRODUCT');

-- AlterTable
ALTER TABLE "businesses" ADD COLUMN     "lastSaleNumber" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "saleId" TEXT;

-- CreateTable
CREATE TABLE "sales" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "appointmentId" TEXT,
    "clientId" TEXT,
    "subtotal" DECIMAL(10,2) NOT NULL,
    "taxTotal" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(10,2) NOT NULL,
    "cashRounding" DECIMAL(4,2) NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL,
    "takenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "takenById" TEXT,
    "voidedAt" TIMESTAMP(3),
    "voidedById" TEXT,
    "voidReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sale_lines" (
    "id" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "kind" "SaleLineKind" NOT NULL,
    "serviceId" TEXT,
    "productId" TEXT,
    "staffId" TEXT,
    "name" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unitPrice" DECIMAL(10,2) NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "taxRateIds" TEXT[],

    CONSTRAINT "sale_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sale_taxes" (
    "id" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "taxRateId" TEXT,
    "refundId" TEXT,
    "name" TEXT NOT NULL,
    "rate" DECIMAL(6,3) NOT NULL,
    "taxable" DECIMAL(10,2) NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "sale_taxes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tax_rates" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "rate" DECIMAL(6,3) NOT NULL,
    "registrationNumber" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "onServices" BOOLEAN NOT NULL DEFAULT true,
    "onProducts" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tax_rates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tax_choices" (
    "id" TEXT NOT NULL,
    "taxRateId" TEXT NOT NULL,
    "serviceId" TEXT,
    "productId" TEXT,
    "applies" BOOLEAN NOT NULL,

    CONSTRAINT "tax_choices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "sales_businessId_takenAt_idx" ON "sales"("businessId", "takenAt");

-- CreateIndex
CREATE INDEX "sales_appointmentId_idx" ON "sales"("appointmentId");

-- CreateIndex
CREATE INDEX "sales_clientId_idx" ON "sales"("clientId");

-- CreateIndex
CREATE UNIQUE INDEX "sales_businessId_number_key" ON "sales"("businessId", "number");

-- CreateIndex
CREATE INDEX "sale_lines_saleId_idx" ON "sale_lines"("saleId");

-- CreateIndex
CREATE INDEX "sale_lines_staffId_idx" ON "sale_lines"("staffId");

-- CreateIndex
CREATE INDEX "sale_taxes_saleId_idx" ON "sale_taxes"("saleId");

-- CreateIndex
CREATE INDEX "sale_taxes_refundId_idx" ON "sale_taxes"("refundId");

-- CreateIndex
CREATE INDEX "tax_rates_businessId_idx" ON "tax_rates"("businessId");

-- CreateIndex
CREATE INDEX "tax_choices_serviceId_idx" ON "tax_choices"("serviceId");

-- CreateIndex
CREATE INDEX "tax_choices_productId_idx" ON "tax_choices"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "tax_choices_taxRateId_serviceId_key" ON "tax_choices"("taxRateId", "serviceId");

-- CreateIndex
CREATE UNIQUE INDEX "tax_choices_taxRateId_productId_key" ON "tax_choices"("taxRateId", "productId");

-- CreateIndex
CREATE INDEX "transactions_saleId_idx" ON "transactions"("saleId");

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "sales_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "sales_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "appointments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "sales_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "sales_takenById_fkey" FOREIGN KEY ("takenById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "sales_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sale_lines" ADD CONSTRAINT "sale_lines_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "sales"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sale_lines" ADD CONSTRAINT "sale_lines_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "services"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sale_lines" ADD CONSTRAINT "sale_lines_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sale_lines" ADD CONSTRAINT "sale_lines_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sale_taxes" ADD CONSTRAINT "sale_taxes_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "sales"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sale_taxes" ADD CONSTRAINT "sale_taxes_taxRateId_fkey" FOREIGN KEY ("taxRateId") REFERENCES "tax_rates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sale_taxes" ADD CONSTRAINT "sale_taxes_refundId_fkey" FOREIGN KEY ("refundId") REFERENCES "transactions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_rates" ADD CONSTRAINT "tax_rates_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_choices" ADD CONSTRAINT "tax_choices_taxRateId_fkey" FOREIGN KEY ("taxRateId") REFERENCES "tax_rates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_choices" ADD CONSTRAINT "tax_choices_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "services"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_choices" ADD CONSTRAINT "tax_choices_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "sales"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- One meaning for a refund (#118): amounts are positive, `type` says which way
-- the money went. The sample data stored refunds and chair rent as negative.
UPDATE "transactions" SET "amount" = ABS("amount") WHERE "amount" < 0;
UPDATE "transactions" SET "commissionAmount" = ABS("commissionAmount") WHERE "commissionAmount" < 0;
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_amount_not_negative" CHECK ("amount" >= 0);

-- Every payment so far becomes the sale it paid for, so reports read one kind
-- of record. Only sample data has any: no screen could record a payment.
INSERT INTO "sales" ("id", "businessId", "number", "appointmentId", "clientId", "subtotal", "total", "currency", "takenAt", "takenById", "createdAt", "updatedAt")
SELECT 'sale_' || t."id", t."businessId",
       ROW_NUMBER() OVER (PARTITION BY t."businessId" ORDER BY t."createdAt", t."id"),
       t."appointmentId", a."clientId", t."amount", t."amount", t."currency",
       t."createdAt", t."userId", t."createdAt", t."createdAt"
FROM "transactions" t
LEFT JOIN "appointments" a ON a."id" = t."appointmentId"
WHERE t."type" = 'PAYMENT' AND t."status" = 'COMPLETED';

INSERT INTO "sale_lines" ("id", "saleId", "position", "kind", "staffId", "name", "unitPrice", "amount", "taxRateIds")
SELECT 'line_' || t."id", 'sale_' || t."id", 1, 'SERVICE', t."staffId",
       COALESCE(NULLIF(REPLACE(t."description", 'Payment for services: ', ''), ''), 'Services'),
       t."amount", t."amount", '{}'
FROM "transactions" t
WHERE t."type" = 'PAYMENT' AND t."status" = 'COMPLETED';

UPDATE "transactions" SET "saleId" = 'sale_' || "id"
WHERE "type" = 'PAYMENT' AND "status" = 'COMPLETED';

-- A tip or a refund belongs to its visit's first sale, where there is one.
UPDATE "transactions" t SET "saleId" = s."id"
FROM (
  SELECT DISTINCT ON ("appointmentId") "id", "appointmentId"
  FROM "sales" WHERE "appointmentId" IS NOT NULL
  ORDER BY "appointmentId", "number"
) s
WHERE t."appointmentId" = s."appointmentId" AND t."type" IN ('TIP', 'REFUND');

UPDATE "businesses" b SET "lastSaleNumber" = s."last"
FROM (SELECT "businessId", MAX("number") AS "last" FROM "sales" GROUP BY "businessId") s
WHERE s."businessId" = b."id";
