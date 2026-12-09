-- A salon's uploaded logo, re-encoded and served by Lumina (#162).
CREATE TABLE "business_logos" (
    "businessId" TEXT NOT NULL,
    "png" BYTEA NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "plate" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "business_logos_pkey" PRIMARY KEY ("businessId")
);

ALTER TABLE "business_logos" ADD CONSTRAINT "business_logos_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
