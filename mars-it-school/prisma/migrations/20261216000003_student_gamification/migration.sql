BEGIN;

CREATE TABLE "DailyPracticeDay" (
  "studentId" TEXT NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "date" TEXT NOT NULL,
  "completed" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
  "streak" INTEGER NOT NULL DEFAULT 0 CHECK ("streak" >= 0),
  "streakBonus" INTEGER NOT NULL DEFAULT 0 CHECK ("streakBonus" >= 0),
  CONSTRAINT "DailyPracticeDay_pkey" PRIMARY KEY ("studentId", "date"),
  CONSTRAINT "DailyPracticeDay_completed_slots" CHECK (
    "completed" <@ ARRAY[0, 1, 2] AND cardinality("completed") <= 3
  )
);
CREATE TABLE "RewardProduct" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "price" INTEGER NOT NULL CHECK ("price" > 0),
  "tone" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE "CoinPurchase" (
  "studentId" TEXT NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "productId" TEXT NOT NULL REFERENCES "RewardProduct"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "amount" INTEGER NOT NULL CHECK ("amount" > 0),
  "purchasedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoinPurchase_pkey" PRIMARY KEY ("studentId", "productId")
);
CREATE INDEX "CoinPurchase_studentId_purchasedAt_idx" ON "CoinPurchase"("studentId", "purchasedAt");
ALTER TABLE "Student" ADD COLUMN "avatarProductId" TEXT,
  ADD CONSTRAINT "Student_avatarProductId_fkey" FOREIGN KEY ("avatarProductId")
  REFERENCES "RewardProduct"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "RewardProduct" ("id", "name", "description", "price", "tone") VALUES
  ('orbit-avatar', 'Ko‘k orbita', 'Profil avatari uchun ko‘k fon.', 20, 'orbit'),
  ('aurora-avatar', 'Yashil qutb yog‘dusi', 'Profil avatari uchun yashil fon.', 35, 'aurora');

COMMIT;
