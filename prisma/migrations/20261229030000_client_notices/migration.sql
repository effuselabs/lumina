-- CreateTable
CREATE TABLE "client_notices" (
    "appointmentId" TEXT NOT NULL,
    "startTime" TIMESTAMP(3),
    "staffId" TEXT,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "tries" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "client_notices_pkey" PRIMARY KEY ("appointmentId")
);

-- CreateIndex
CREATE INDEX "client_notices_dueAt_idx" ON "client_notices"("dueAt");

-- AddForeignKey
ALTER TABLE "client_notices" ADD CONSTRAINT "client_notices_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

