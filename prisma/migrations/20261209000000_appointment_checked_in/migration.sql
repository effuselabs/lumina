-- When the client arrived (#160). Separate from the status: a client can
-- arrive before their time, and arriving is not the service starting.
ALTER TABLE "appointments" ADD COLUMN "checkedInAt" TIMESTAMP(3);
