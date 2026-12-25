-- AlterTable
ALTER TABLE "MultiplayerMatch" ADD COLUMN     "completionReason" TEXT NOT NULL DEFAULT 'normal',
ADD COLUMN     "forfeitedByPlayerId" TEXT,
ADD COLUMN     "loserRatingMultiplier" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "winnerRatingMultiplier" INTEGER NOT NULL DEFAULT 1;
