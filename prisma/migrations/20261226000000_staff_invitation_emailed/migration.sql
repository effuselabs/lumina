-- When an invitation's email last went out (#247). Null for every invitation
-- so far, which is true: none was ever sent.
ALTER TABLE "staff_invitations" ADD COLUMN "emailedAt" TIMESTAMP(3);
