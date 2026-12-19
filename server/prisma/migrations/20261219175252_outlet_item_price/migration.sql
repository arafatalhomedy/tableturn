-- CreateTable
CREATE TABLE "OutletItemPrice" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "outletId" TEXT NOT NULL,
    "sizeId" TEXT NOT NULL,
    "pricePaise" INTEGER NOT NULL,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "isSoldOut" BOOLEAN NOT NULL DEFAULT false,
    "stockLimit" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "deactivatedAt" TIMESTAMP(3),

    CONSTRAINT "OutletItemPrice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OutletItemPrice_companyId_idx" ON "OutletItemPrice"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "OutletItemPrice_outletId_sizeId_key" ON "OutletItemPrice"("outletId", "sizeId");

-- AddForeignKey
ALTER TABLE "OutletItemPrice" ADD CONSTRAINT "OutletItemPrice_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutletItemPrice" ADD CONSTRAINT "OutletItemPrice_outletId_fkey" FOREIGN KEY ("outletId") REFERENCES "Outlet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutletItemPrice" ADD CONSTRAINT "OutletItemPrice_sizeId_fkey" FOREIGN KEY ("sizeId") REFERENCES "ItemSize"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
