BEGIN;
CREATE TABLE "Branch" ("id" TEXT PRIMARY KEY, "name" TEXT NOT NULL);
CREATE UNIQUE INDEX "Branch_name_key" ON "Branch"("name");
ALTER TABLE "Group" ADD COLUMN "branchId" TEXT REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Group_branchId_idx" ON "Group"("branchId");

ALTER TABLE "RewardProduct"
  ADD COLUMN "category" TEXT NOT NULL DEFAULT 'DECOR' CHECK ("category" IN ('PHYSICAL','DIGITAL','CLOTHING','ACCESSORY','DECOR','STREAK')),
  ADD COLUMN "imageUrl" TEXT,
  ADD COLUMN "deliveryUrl" TEXT,
  ADD COLUMN "stock" INTEGER NOT NULL DEFAULT 0 CHECK ("stock" >= 0);
UPDATE "RewardProduct" SET "stock" = 100 WHERE id IN ('orbit-avatar','aurora-avatar');
INSERT INTO "RewardProduct" (id,name,description,price,tone,category,stock) VALUES
  ('violet-suit','Binafsha skafandr','3D avataringiz uchun binafsha kosmik kiyim.',30,'violet','CLOTHING',100),
  ('gold-orbit-badge','Oltin orbit nishoni','Avataringiz ko‘ksiga taqiladigan oltin nishon.',25,'goldbadge','ACCESSORY',100),
  ('streak-shield','Streak himoyasi','Bir kunlik uzilishdan keyin ketma-ketlikni tiklashda avtomatik ishlatiladi.',15,'','STREAK',100);

ALTER TABLE "CoinPurchase"
  ADD COLUMN "id" TEXT,
  ADD COLUMN "productName" TEXT,
  ADD COLUMN "category" TEXT,
  ADD COLUMN "deliveryUrl" TEXT,
  ADD COLUMN "status" TEXT NOT NULL DEFAULT 'PENDING' CHECK ("status" IN ('PENDING','READY','FULFILLED','CANCELLED')),
  ADD COLUMN "requestId" TEXT,
  ADD COLUMN "cancelledAt" TIMESTAMP(3),
  ADD COLUMN "consumedAt" TIMESTAMP(3),
  ADD COLUMN "updatedAt" TIMESTAMP(3);
UPDATE "CoinPurchase" purchase SET "id" = 'legacy-' || md5(purchase."studentId" || ':' || purchase."productId"),
  "productName" = product.name, "category" = product.category, "status" = 'FULFILLED',
  "updatedAt" = purchase."purchasedAt"
FROM "RewardProduct" product WHERE product.id=purchase."productId";
ALTER TABLE "CoinPurchase" DROP CONSTRAINT "CoinPurchase_pkey",
  ALTER COLUMN "id" SET NOT NULL, ALTER COLUMN "category" SET NOT NULL,
  ALTER COLUMN "productName" SET NOT NULL, ALTER COLUMN "updatedAt" SET NOT NULL,
  ADD CONSTRAINT "CoinPurchase_pkey" PRIMARY KEY ("id");
CREATE UNIQUE INDEX "CoinPurchase_studentId_requestId_key" ON "CoinPurchase"("studentId","requestId");
CREATE INDEX "CoinPurchase_studentId_productId_status_idx" ON "CoinPurchase"("studentId","productId","status");
COMMIT;
