-- DropForeignKey
ALTER TABLE "staff" DROP CONSTRAINT "staff_userId_fkey";

-- DropIndex
DROP INDEX "staff_userId_key";

-- AlterTable
ALTER TABLE "staff" ALTER COLUMN "userId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "staff_invitations" ADD COLUMN     "staffId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "staff_businessId_userId_key" ON "staff"("businessId", "userId");

-- CreateIndex
CREATE INDEX "staff_invitations_staffId_idx" ON "staff_invitations"("staffId");

-- AddForeignKey
ALTER TABLE "staff" ADD CONSTRAINT "staff_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_invitations" ADD CONSTRAINT "staff_invitations_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

