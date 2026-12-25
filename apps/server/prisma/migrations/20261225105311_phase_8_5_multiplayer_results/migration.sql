-- CreateTable
CREATE TABLE "MultiplayerMatch" (
    "id" TEXT NOT NULL,
    "matchType" TEXT NOT NULL DEFAULT 'random',
    "rankedEligible" BOOLEAN NOT NULL DEFAULT true,
    "category" TEXT NOT NULL,
    "difficultyMode" TEXT NOT NULL,
    "playerAId" TEXT NOT NULL,
    "playerBId" TEXT NOT NULL,
    "playerATeamCode" TEXT NOT NULL,
    "playerBTeamCode" TEXT NOT NULL,
    "playerARating" INTEGER NOT NULL,
    "playerBRating" INTEGER NOT NULL,
    "winnerPlayerId" TEXT,
    "winnerTeamCode" TEXT,
    "headline" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "summaryPayload" JSONB NOT NULL,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MultiplayerMatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MultiplayerDelivery" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "superOverRound" INTEGER NOT NULL,
    "inningsNumber" INTEGER NOT NULL,
    "ballNumber" INTEGER NOT NULL,
    "overNotation" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "questionId" TEXT,
    "questionText" TEXT NOT NULL,
    "strategy" TEXT NOT NULL,
    "batterPlayerId" TEXT NOT NULL,
    "bowlerPlayerId" TEXT NOT NULL,
    "batterOutcome" TEXT NOT NULL,
    "bowlerOutcome" TEXT NOT NULL,
    "batterSelectedText" TEXT,
    "bowlerSelectedText" TEXT,
    "correctAnswerText" TEXT NOT NULL,
    "explanation" TEXT,
    "runs" INTEGER NOT NULL,
    "isWicket" BOOLEAN NOT NULL,
    "resultLabel" TEXT NOT NULL,
    "updatedScore" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MultiplayerDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MultiplayerMatch_playerAId_completedAt_idx" ON "MultiplayerMatch"("playerAId", "completedAt");

-- CreateIndex
CREATE INDEX "MultiplayerMatch_playerBId_completedAt_idx" ON "MultiplayerMatch"("playerBId", "completedAt");

-- CreateIndex
CREATE INDEX "MultiplayerDelivery_matchId_idx" ON "MultiplayerDelivery"("matchId");

-- CreateIndex
CREATE UNIQUE INDEX "MultiplayerDelivery_matchId_superOverRound_inningsNumber_ba_key" ON "MultiplayerDelivery"("matchId", "superOverRound", "inningsNumber", "ballNumber");

-- AddForeignKey
ALTER TABLE "MultiplayerDelivery" ADD CONSTRAINT "MultiplayerDelivery_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "MultiplayerMatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
