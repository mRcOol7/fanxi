-- CreateTable
CREATE TABLE "SeasonArchive" (
    "id" TEXT NOT NULL,
    "seasonId" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "qualificationThreshold" INTEGER NOT NULL,
    "totalMatches" INTEGER NOT NULL,
    "hasChampion" BOOLEAN NOT NULL DEFAULT false,
    "finalizedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeasonArchive_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeasonTeamStanding" (
    "id" TEXT NOT NULL,
    "seasonId" TEXT NOT NULL,
    "teamCode" TEXT NOT NULL,
    "finalRank" INTEGER,
    "award" TEXT,
    "qualificationStatus" TEXT NOT NULL,
    "rawRating" DOUBLE PRECISION NOT NULL,
    "adjustedRating" DOUBLE PRECISION NOT NULL,
    "roundedRating" INTEGER NOT NULL,
    "matchesPlayed" INTEGER NOT NULL,
    "wins" INTEGER NOT NULL,
    "losses" INTEGER NOT NULL,
    "draws" INTEGER NOT NULL,
    "winPercentage" DOUBLE PRECISION,
    "accuracy" DOUBLE PRECISION,
    "currentStreak" INTEGER NOT NULL,
    "bestStreak" INTEGER NOT NULL,

    CONSTRAINT "SeasonTeamStanding_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SeasonArchive_seasonId_key" ON "SeasonArchive"("seasonId");

-- CreateIndex
CREATE INDEX "SeasonArchive_endsAt_idx" ON "SeasonArchive"("endsAt");

-- CreateIndex
CREATE INDEX "SeasonTeamStanding_seasonId_finalRank_idx" ON "SeasonTeamStanding"("seasonId", "finalRank");

-- CreateIndex
CREATE INDEX "SeasonTeamStanding_teamCode_award_idx" ON "SeasonTeamStanding"("teamCode", "award");

-- CreateIndex
CREATE UNIQUE INDEX "SeasonTeamStanding_seasonId_teamCode_key" ON "SeasonTeamStanding"("seasonId", "teamCode");

-- AddForeignKey
ALTER TABLE "SeasonTeamStanding" ADD CONSTRAINT "SeasonTeamStanding_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "SeasonArchive"("seasonId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeasonTeamStanding" ADD CONSTRAINT "SeasonTeamStanding_teamCode_fkey" FOREIGN KEY ("teamCode") REFERENCES "Team"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
