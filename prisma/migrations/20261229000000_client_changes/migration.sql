-- How long before a visit its client can still move or cancel it online (#84).
ALTER TABLE "public_booking_configs" ADD COLUMN "changeNoticeHours" INTEGER DEFAULT 24;
