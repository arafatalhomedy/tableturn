-- AlterTable
ALTER TABLE "OutletItemPrice" ADD COLUMN     "soldDateIst" TEXT,
ADD COLUMN     "soldToday" INTEGER NOT NULL DEFAULT 0;
