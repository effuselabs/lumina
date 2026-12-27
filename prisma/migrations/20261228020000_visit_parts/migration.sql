-- A visit in parts (#277): the stretches of it that hold a stylist's time.
-- Nothing on screen changes; every visit so far gets the one part it was.
CREATE TABLE "appointment_parts" (
    "id" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "startTime" TIMESTAMP(3) NOT NULL,
    "endTime" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "appointment_parts_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "appointment_parts_staffId_startTime_idx" ON "appointment_parts"("staffId", "startTime");
CREATE INDEX "appointment_parts_appointmentId_idx" ON "appointment_parts"("appointmentId");

ALTER TABLE "appointment_parts" ADD CONSTRAINT "appointment_parts_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "appointment_parts" ADD CONSTRAINT "appointment_parts_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "appointment_parts" ("id", "appointmentId", "staffId", "startTime", "endTime")
SELECT 'part_' || "id", "id", "staffId", "startTime", "endTime" FROM "appointments";

-- Whether a stylist is free is read from the parts, so a visit saved without
-- them, or moved without moving them, would let its slot be booked twice.
-- Checked when the transaction commits, so the two can be written in either
-- order.
CREATE FUNCTION "appointment_parts_cover_visit"() RETURNS trigger AS $$
DECLARE
  visit RECORD;
  covered RECORD;
BEGIN
  SELECT "startTime", "endTime" INTO visit
  FROM "appointments" WHERE "id" = NEW."id";
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT MIN("startTime") AS "from", MAX("endTime") AS "until" INTO covered
  FROM "appointment_parts" WHERE "appointmentId" = NEW."id";
  IF covered."from" IS DISTINCT FROM visit."startTime"
     OR covered."until" IS DISTINCT FROM visit."endTime" THEN
    RAISE EXCEPTION 'Appointment % must be covered by its parts', NEW."id"
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER "appointments_covered_by_parts"
AFTER INSERT OR UPDATE OF "startTime", "endTime" ON "appointments"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION "appointment_parts_cover_visit"();
