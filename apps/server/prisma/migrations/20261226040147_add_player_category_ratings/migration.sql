-- CreateTable
CREATE TABLE "PlayerCategoryRating" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "rating" INTEGER NOT NULL DEFAULT 1200,
    "highestRating" INTEGER NOT NULL DEFAULT 1200,
    "matchesPlayed" INTEGER NOT NULL DEFAULT 0,
    "wins" INTEGER NOT NULL DEFAULT 0,
    "losses" INTEGER NOT NULL DEFAULT 0,
    "draws" INTEGER NOT NULL DEFAULT 0,
    "currentStreak" INTEGER NOT NULL DEFAULT 0,
    "bestStreak" INTEGER NOT NULL DEFAULT 0,
    "correctAnswers" INTEGER NOT NULL DEFAULT 0,
    "incorrectAnswers" INTEGER NOT NULL DEFAULT 0,
    "timeouts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlayerCategoryRating_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlayerRatingHistory" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "difficultyMode" TEXT NOT NULL,
    "teamCode" TEXT NOT NULL,
    "opponentPlayerId" TEXT NOT NULL,
    "opponentTeamCode" TEXT NOT NULL,
    "opponentPreRating" INTEGER NOT NULL,
    "oldRating" INTEGER NOT NULL,
    "newRating" INTEGER NOT NULL,
    "delta" INTEGER NOT NULL,
    "expectedScore" DOUBLE PRECISION NOT NULL,
    "actualScore" DOUBLE PRECISION NOT NULL,
    "kFactor" INTEGER NOT NULL,
    "matchResult" TEXT NOT NULL,
    "completionReason" TEXT NOT NULL,
    "isForfeit" BOOLEAN NOT NULL DEFAULT false,
    "multiplier" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlayerRatingHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlayerCategoryRating_playerId_idx" ON "PlayerCategoryRating"("playerId");

-- CreateIndex
CREATE INDEX "PlayerCategoryRating_category_rating_idx" ON "PlayerCategoryRating"("category", "rating");

-- CreateIndex
CREATE UNIQUE INDEX "PlayerCategoryRating_playerId_category_key" ON "PlayerCategoryRating"("playerId", "category");

-- CreateIndex
CREATE INDEX "PlayerRatingHistory_playerId_category_createdAt_idx" ON "PlayerRatingHistory"("playerId", "category", "createdAt");

-- CreateIndex
CREATE INDEX "PlayerRatingHistory_playerId_createdAt_idx" ON "PlayerRatingHistory"("playerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PlayerRatingHistory_matchId_playerId_key" ON "PlayerRatingHistory"("matchId", "playerId");

-- AddForeignKey
ALTER TABLE "PlayerCategoryRating" ADD CONSTRAINT "PlayerCategoryRating_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "AnonymousPlayer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayerRatingHistory" ADD CONSTRAINT "PlayerRatingHistory_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "AnonymousPlayer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayerRatingHistory" ADD CONSTRAINT "PlayerRatingHistory_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "MultiplayerMatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
