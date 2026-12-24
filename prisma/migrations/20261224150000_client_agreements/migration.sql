-- CreateEnum
CREATE TYPE "AgreementItemSource" AS ENUM ('INSTAGRAM_POST', 'INSTAGRAM_STILL', 'INSTAGRAM_IMAGE', 'INSTAGRAM_CAROUSEL', 'INSTAGRAM_VIDEO', 'REPORT', 'MANUAL');

-- CreateEnum
CREATE TYPE "AgreementItemRecurrence" AS ENUM ('MONTHLY', 'TOTAL', 'UP_TO');

-- CreateTable
CREATE TABLE "ClientAgreement" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "invoiceNumber" TEXT,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClientAgreement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClientAgreementItem" (
    "id" TEXT NOT NULL,
    "agreementId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "recurrence" "AgreementItemRecurrence" NOT NULL DEFAULT 'MONTHLY',
    "source" "AgreementItemSource" NOT NULL DEFAULT 'MANUAL',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ClientAgreementItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClientAgreementProgress" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "periodIndex" INTEGER NOT NULL,
    "done" INTEGER NOT NULL DEFAULT 0,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClientAgreementProgress_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ClientAgreement_clientId_startDate_idx" ON "ClientAgreement"("clientId", "startDate");

-- CreateIndex
CREATE INDEX "ClientAgreementItem_agreementId_idx" ON "ClientAgreementItem"("agreementId");

-- CreateIndex
CREATE UNIQUE INDEX "ClientAgreementProgress_itemId_periodIndex_key" ON "ClientAgreementProgress"("itemId", "periodIndex");

-- AddForeignKey
ALTER TABLE "ClientAgreement" ADD CONSTRAINT "ClientAgreement_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientAgreementItem" ADD CONSTRAINT "ClientAgreementItem_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "ClientAgreement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientAgreementProgress" ADD CONSTRAINT "ClientAgreementProgress_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "ClientAgreementItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientAgreementProgress" ADD CONSTRAINT "ClientAgreementProgress_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
