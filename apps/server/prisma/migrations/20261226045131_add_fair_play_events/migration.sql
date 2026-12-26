-- CreateTable
CREATE TABLE "FairPlayEvent" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "matchId" TEXT,
    "eventType" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'info',
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FairPlayEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FairPlayEvent_playerId_createdAt_idx" ON "FairPlayEvent"("playerId", "createdAt");

-- CreateIndex
CREATE INDEX "FairPlayEvent_eventType_createdAt_idx" ON "FairPlayEvent"("eventType", "createdAt");

-- AddForeignKey
ALTER TABLE "FairPlayEvent" ADD CONSTRAINT "FairPlayEvent_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "AnonymousPlayer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
