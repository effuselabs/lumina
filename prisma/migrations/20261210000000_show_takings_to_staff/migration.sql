-- Stylists see the day's takings on My day only when the owner says so (#161).
ALTER TABLE "businesses" ADD COLUMN "showTakingsToStaff" BOOLEAN NOT NULL DEFAULT false;
