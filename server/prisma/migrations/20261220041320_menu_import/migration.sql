-- CreateEnum
CREATE TYPE "ImportJobStatus" AS ENUM ('QUEUED', 'RUNNING', 'DONE', 'FAILED');

-- CreateEnum
CREATE TYPE "RowOutcome" AS ENUM ('LOADED', 'CORRECTED', 'LEFT_OUT');

-- CreateEnum
CREATE TYPE "SheetName" AS ENUM ('ITEMS', 'MODIFIERS');

-- CreateTable
CREATE TABLE "MenuImportJob" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "uploadedByUserId" TEXT NOT NULL,
    "status" "ImportJobStatus" NOT NULL DEFAULT 'QUEUED',
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "loadedCount" INTEGER NOT NULL DEFAULT 0,
    "correctedCount" INTEGER NOT NULL DEFAULT 0,
    "leftOutCount" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "MenuImportJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MenuImportRow" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "sheet" "SheetName" NOT NULL,
    "sourceRow" INTEGER NOT NULL,
    "outcome" "RowOutcome" NOT NULL,
    "reason" TEXT,
    "beforeValue" TEXT,
    "afterValue" TEXT,

    CONSTRAINT "MenuImportRow_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MenuImportJob_companyId_idx" ON "MenuImportJob"("companyId");

-- CreateIndex
CREATE INDEX "MenuImportRow_companyId_idx" ON "MenuImportRow"("companyId");

-- CreateIndex
CREATE INDEX "MenuImportRow_jobId_idx" ON "MenuImportRow"("jobId");

-- AddForeignKey
ALTER TABLE "MenuImportJob" ADD CONSTRAINT "MenuImportJob_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuImportRow" ADD CONSTRAINT "MenuImportRow_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuImportRow" ADD CONSTRAINT "MenuImportRow_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "MenuImportJob"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
