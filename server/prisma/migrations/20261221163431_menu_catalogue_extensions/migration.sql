-- AlterTable
ALTER TABLE "ItemSize" ADD COLUMN     "itemCode" TEXT;

-- AlterTable
ALTER TABLE "MenuImportJob" ADD COLUMN     "errorMessage" TEXT;

-- AlterTable
ALTER TABLE "MenuImportRow" ADD COLUMN     "details" TEXT;

-- AlterTable
ALTER TABLE "ModifierGroup" ADD COLUMN     "maxPicks" INTEGER,
ADD COLUMN     "minPicks" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "ModifierOption" ADD COLUMN     "canonicalKey" TEXT;

-- CreateIndex
CREATE INDEX "ModifierOption_companyId_canonicalKey_idx" ON "ModifierOption"("companyId", "canonicalKey");
