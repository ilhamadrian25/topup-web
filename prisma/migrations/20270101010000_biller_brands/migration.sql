-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "brandCode" TEXT,
ADD COLUMN     "isFeatured" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "BillerBrand" (
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "gameId" TEXT,
    "label" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isIgnored" BOOLEAN NOT NULL DEFAULT false,
    "productCount" INTEGER NOT NULL DEFAULT 0,
    "availableCount" INTEGER NOT NULL DEFAULT 0,
    "lastSeenAt" TIMESTAMP(3),

    CONSTRAINT "BillerBrand_pkey" PRIMARY KEY ("code")
);

-- CreateIndex
CREATE INDEX "BillerBrand_gameId_idx" ON "BillerBrand"("gameId");

-- AddForeignKey
ALTER TABLE "BillerBrand" ADD CONSTRAINT "BillerBrand_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Pindahkan mapping lama (satu brand per game).
INSERT INTO "BillerBrand" ("code", "name", "gameId") SELECT "billerBrandCode", "name", "id" FROM "Game";
