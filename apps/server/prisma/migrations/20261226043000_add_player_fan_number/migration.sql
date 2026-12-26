-- Step 1: Add nullable column first
ALTER TABLE "AnonymousPlayer" ADD COLUMN "fanNumber" INTEGER;

-- Step 2: Backfill existing rows with unique random 5-digit fan numbers (10000-99999)
WITH numbered_players AS (
  SELECT "id", ROW_NUMBER() OVER (ORDER BY "createdAt", "id") AS rn
  FROM "AnonymousPlayer"
  WHERE "fanNumber" IS NULL
),
random_pool AS (
  SELECT num, ROW_NUMBER() OVER (ORDER BY random()) AS rn
  FROM generate_series(10000, 99999) AS num
)
UPDATE "AnonymousPlayer" p
SET "fanNumber" = rp.num
FROM numbered_players np
JOIN random_pool rp ON rp.rn = np.rn
WHERE p."id" = np."id";

-- Step 3: Enforce NOT NULL and unique index
ALTER TABLE "AnonymousPlayer" ALTER COLUMN "fanNumber" SET NOT NULL;
CREATE UNIQUE INDEX "AnonymousPlayer_fanNumber_key" ON "AnonymousPlayer"("fanNumber");
