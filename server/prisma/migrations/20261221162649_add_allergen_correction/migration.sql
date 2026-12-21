-- CreateTable
CREATE TABLE "AllergenCorrection" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "menuItemId" TEXT,
    "modifierOptionId" TEXT,
    "field" TEXT NOT NULL,
    "oldValue" TEXT NOT NULL,
    "newValue" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "changedByUserId" TEXT NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "deactivatedAt" TIMESTAMP(3),

    CONSTRAINT "AllergenCorrection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AllergenCorrection_companyId_idx" ON "AllergenCorrection"("companyId");

-- AddForeignKey
ALTER TABLE "AllergenCorrection" ADD CONSTRAINT "AllergenCorrection_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AllergenCorrection" ADD CONSTRAINT "AllergenCorrection_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "MenuItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AllergenCorrection" ADD CONSTRAINT "AllergenCorrection_modifierOptionId_fkey" FOREIGN KEY ("modifierOptionId") REFERENCES "ModifierOption"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AllergenCorrection" ADD CONSTRAINT "AllergenCorrection_changedByUserId_fkey" FOREIGN KEY ("changedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- D45: a correction points to exactly one target, a menu item or a choice
ALTER TABLE "AllergenCorrection"
  ADD CONSTRAINT "AllergenCorrection_exactly_one_target"
  CHECK (("menuItemId" IS NOT NULL)::int + ("modifierOptionId" IS NOT NULL)::int = 1);