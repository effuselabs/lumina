-- CreateTable
CREATE TABLE "till_closes" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "openingFloat" DECIMAL(10,2) NOT NULL,
    "paidOut" DECIMAL(10,2) NOT NULL,
    "expected" DECIMAL(10,2) NOT NULL,
    "counted" DECIMAL(10,2) NOT NULL,
    "note" TEXT,
    "closedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedById" TEXT,

    CONSTRAINT "till_closes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "till_closes_businessId_date_idx" ON "till_closes"("businessId", "date");

-- AddForeignKey
ALTER TABLE "till_closes" ADD CONSTRAINT "till_closes_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "till_closes" ADD CONSTRAINT "till_closes_closedById_fkey" FOREIGN KEY ("closedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- The difference is worked out from these, so a negative one would hide a
-- shortage.
ALTER TABLE "till_closes" ADD CONSTRAINT "till_closes_amounts_not_negative"
  CHECK ("openingFloat" >= 0 AND "paidOut" >= 0 AND "counted" >= 0);
