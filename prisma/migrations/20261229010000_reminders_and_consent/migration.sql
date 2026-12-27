-- When a client was reminded of a visit (#195), whether they want reminders
-- (#282), and when and where they agreed to offers and news (#281).

-- CreateEnum
CREATE TYPE "ConsentSource" AS ENUM ('ONLINE_BOOKING', 'SALON', 'EMAIL_LINK');

-- AlterTable
ALTER TABLE "appointments" ADD COLUMN     "reminderSentAt" TIMESTAMP(3),
ADD COLUMN     "reminderTries" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "clients" ADD COLUMN     "emailConsentAt" TIMESTAMP(3),
ADD COLUMN     "emailConsentFrom" "ConsentSource",
ADD COLUMN     "emailReminders" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "smsConsentAt" TIMESTAMP(3),
ADD COLUMN     "smsConsentFrom" "ConsentSource",
ALTER COLUMN "emailMarketing" SET DEFAULT false,
ALTER COLUMN "smsMarketing" SET DEFAULT false;


-- CreateIndex
CREATE INDEX "appointments_startTime_idx" ON "appointments"("startTime");

-- Every client so far was marked as agreeing, whether or not anyone had asked.
-- The two can't be told apart now, so all of them start again as no.
UPDATE "clients" SET "emailMarketing" = false, "smsMarketing" = false;
