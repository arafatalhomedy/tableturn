-- AlterTable
ALTER TABLE "Outlet" ADD COLUMN     "callPickupOnDrinksOnly" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "qrPayBeforeBar" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "tableQrEnabled" BOOLEAN NOT NULL DEFAULT false;
