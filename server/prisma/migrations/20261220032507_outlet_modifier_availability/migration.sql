-- CreateTable
CREATE TABLE "OutletModifierAvailability" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "outletId" TEXT NOT NULL,
    "modifierOptionId" TEXT NOT NULL,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "isSoldOut" BOOLEAN NOT NULL DEFAULT false,
    "unavailableDaysOfWeek" INTEGER[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "deactivatedAt" TIMESTAMP(3),

    CONSTRAINT "OutletModifierAvailability_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OutletModifierAvailability_companyId_idx" ON "OutletModifierAvailability"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "OutletModifierAvailability_outletId_modifierOptionId_key" ON "OutletModifierAvailability"("outletId", "modifierOptionId");

-- AddForeignKey
ALTER TABLE "OutletModifierAvailability" ADD CONSTRAINT "OutletModifierAvailability_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutletModifierAvailability" ADD CONSTRAINT "OutletModifierAvailability_outletId_fkey" FOREIGN KEY ("outletId") REFERENCES "Outlet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutletModifierAvailability" ADD CONSTRAINT "OutletModifierAvailability_modifierOptionId_fkey" FOREIGN KEY ("modifierOptionId") REFERENCES "ModifierOption"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
