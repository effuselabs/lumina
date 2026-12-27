-- How many times something has been tried lately: signing in, joining a
-- salon, signing up. The key is a hash, so no address or email is kept here.
CREATE TABLE "attempt_counts" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "resetsAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attempt_counts_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "attempt_counts_resetsAt_idx" ON "attempt_counts"("resetsAt");
