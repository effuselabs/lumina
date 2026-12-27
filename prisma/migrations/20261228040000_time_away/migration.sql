-- CreateEnum
CREATE TYPE "TimeAwayKind" AS ENUM ('BREAK', 'BLOCKED', 'DAY_OFF', 'SICK');

-- CreateTable
CREATE TABLE "time_away" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "kind" "TimeAwayKind" NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "weekdays" INTEGER[],
    "startTime" TEXT,
    "endTime" TEXT,
    "note" VARCHAR(200),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "time_away_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "time_away_staffId_startDate_endDate_idx" ON "time_away"("staffId", "startDate", "endDate");

-- CreateIndex
CREATE INDEX "time_away_businessId_startDate_endDate_idx" ON "time_away"("businessId", "startDate", "endDate");

-- CreateIndex
CREATE INDEX "time_away_createdById_idx" ON "time_away"("createdById");

-- AddForeignKey
ALTER TABLE "time_away" ADD CONSTRAINT "time_away_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_away" ADD CONSTRAINT "time_away_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_away" ADD CONSTRAINT "time_away_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Both times or neither, and in order: HH:MM compares as text.
ALTER TABLE "time_away" ADD CONSTRAINT "time_away_times"
  CHECK (("startTime" IS NULL) = ("endTime" IS NULL) AND ("startTime" IS NULL OR "startTime" < "endTime"));

-- Only something weekly can go on without an end.
ALTER TABLE "time_away" ADD CONSTRAINT "time_away_dates"
  CHECK (CASE WHEN "endDate" IS NULL THEN cardinality("weekdays") > 0 ELSE "endDate" >= "startDate" END);
