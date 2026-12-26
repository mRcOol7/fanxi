-- AlterTable
ALTER TABLE "MultiplayerMatch" ADD COLUMN     "teamContributionStatus" TEXT,
ADD COLUMN     "teamExclusionReason" TEXT;

-- CreateTable
CREATE TABLE "TeamRatingPeriod" (
    "id" TEXT NOT NULL,
    "teamCode" TEXT NOT NULL,
    "periodType" TEXT NOT NULL,
    "periodKey" TEXT NOT NULL,
    "rawRating" DOUBLE PRECISION NOT NULL DEFAULT 1500,
    "adjustedRating" DOUBLE PRECISION NOT NULL DEFAULT 1500,
    "previousRawRating" DOUBLE PRECISION NOT NULL DEFAULT 1500,
    "previousAdjustedRating" DOUBLE PRECISION NOT NULL DEFAULT 1500,
    "lastDelta" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "matchesPlayed" INTEGER NOT NULL DEFAULT 0,
    "wins" INTEGER NOT NULL DEFAULT 0,
    "losses" INTEGER NOT NULL DEFAULT 0,
    "draws" INTEGER NOT NULL DEFAULT 0,
    "correctAnswers" INTEGER NOT NULL DEFAULT 0,
    "incorrectAnswers" INTEGER NOT NULL DEFAULT 0,
    "timeouts" INTEGER NOT NULL DEFAULT 0,
    "accuracy" DOUBLE PRECISION,
    "currentStreak" INTEGER NOT NULL DEFAULT 0,
    "bestStreak" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TeamRatingPeriod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamRatingHistory" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "teamCode" TEXT NOT NULL,
    "opponentTeamCode" TEXT NOT NULL,
    "periodType" TEXT NOT NULL,
    "periodKey" TEXT NOT NULL,
    "oldRawRating" DOUBLE PRECISION NOT NULL,
    "newRawRating" DOUBLE PRECISION NOT NULL,
    "rawDelta" DOUBLE PRECISION NOT NULL,
    "oldAdjustedRating" DOUBLE PRECISION NOT NULL,
    "newAdjustedRating" DOUBLE PRECISION NOT NULL,
    "adjustedDelta" DOUBLE PRECISION NOT NULL,
    "opponentPreRawRating" DOUBLE PRECISION NOT NULL,
    "expectedScore" DOUBLE PRECISION NOT NULL,
    "actualScore" DOUBLE PRECISION NOT NULL,
    "matchResult" TEXT NOT NULL,
    "completionReason" TEXT NOT NULL,
    "matchesPlayedAfter" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeamRatingHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamDailyContribution" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "dayKey" TEXT NOT NULL,
    "contributionsUsed" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TeamDailyContribution_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TeamRatingPeriod_periodType_periodKey_adjustedRating_idx" ON "TeamRatingPeriod"("periodType", "periodKey", "adjustedRating");

-- CreateIndex
CREATE UNIQUE INDEX "TeamRatingPeriod_teamCode_periodType_periodKey_key" ON "TeamRatingPeriod"("teamCode", "periodType", "periodKey");

-- CreateIndex
CREATE INDEX "TeamRatingHistory_teamCode_periodType_periodKey_createdAt_idx" ON "TeamRatingHistory"("teamCode", "periodType", "periodKey", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TeamRatingHistory_matchId_teamCode_periodType_key" ON "TeamRatingHistory"("matchId", "teamCode", "periodType");

-- CreateIndex
CREATE INDEX "TeamDailyContribution_dayKey_idx" ON "TeamDailyContribution"("dayKey");

-- CreateIndex
CREATE UNIQUE INDEX "TeamDailyContribution_playerId_dayKey_key" ON "TeamDailyContribution"("playerId", "dayKey");

-- AddForeignKey
ALTER TABLE "TeamRatingPeriod" ADD CONSTRAINT "TeamRatingPeriod_teamCode_fkey" FOREIGN KEY ("teamCode") REFERENCES "Team"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamRatingHistory" ADD CONSTRAINT "TeamRatingHistory_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "MultiplayerMatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamRatingHistory" ADD CONSTRAINT "TeamRatingHistory_teamCode_fkey" FOREIGN KEY ("teamCode") REFERENCES "Team"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamDailyContribution" ADD CONSTRAINT "TeamDailyContribution_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "AnonymousPlayer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
