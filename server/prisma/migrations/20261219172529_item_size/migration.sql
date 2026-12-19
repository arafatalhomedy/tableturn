-- CreateEnum
CREATE TYPE "SizeName" AS ENUM ('REGULAR', 'LARGE');

-- CreateTable
CREATE TABLE "ItemSize" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "name" "SizeName" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "deactivatedAt" TIMESTAMP(3),

    CONSTRAINT "ItemSize_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ItemSize_companyId_idx" ON "ItemSize"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "ItemSize_itemId_name_key" ON "ItemSize"("itemId", "name");

-- AddForeignKey
ALTER TABLE "ItemSize" ADD CONSTRAINT "ItemSize_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemSize" ADD CONSTRAINT "ItemSize_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "MenuItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
