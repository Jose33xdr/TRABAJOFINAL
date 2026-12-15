-- CreateEnum
CREATE TYPE "ControlledDrugCategory" AS ENUM ('NONE', 'PSYCHOTROPIC', 'NARCOTIC');

-- CreateEnum
CREATE TYPE "AgreementProviderType" AS ENUM ('ISAPRE', 'INSURANCE', 'OTHER');

-- CreateEnum
CREATE TYPE "PrescriptionFormat" AS ENUM ('PHYSICAL', 'DIGITAL');

-- CreateEnum
CREATE TYPE "PrescriptionStatus" AS ENUM ('ACTIVE', 'PARTIAL', 'COMPLETED', 'EXPIRED', 'CANCELLED');

-- AlterTable
ALTER TABLE "controlled_drug_records" ADD COLUMN     "prescriptionId" UUID;

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "controlledCategory" "ControlledDrugCategory" NOT NULL DEFAULT 'NONE';

-- AlterTable
ALTER TABLE "sales" ADD COLUMN     "agreementDiscountAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "agreementId" UUID,
ADD COLUMN     "patientId" UUID,
ADD COLUMN     "prescriptionId" UUID;

-- CreateTable
CREATE TABLE "health_agreements" (
    "id" UUID NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "providerType" "AgreementProviderType" NOT NULL,
    "description" VARCHAR(255),
    "discountPercent" DECIMAL(5,2) NOT NULL,
    "maxCoverageAmount" DECIMAL(14,2),
    "validFrom" TIMESTAMP(3),
    "validTo" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "health_agreements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "patients" (
    "id" UUID NOT NULL,
    "rut" VARCHAR(20) NOT NULL,
    "firstName" VARCHAR(100) NOT NULL,
    "lastName" VARCHAR(100) NOT NULL,
    "phone" VARCHAR(30),
    "email" VARCHAR(150),
    "agreementId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "patients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prescriptions" (
    "id" UUID NOT NULL,
    "code" VARCHAR(80) NOT NULL,
    "format" "PrescriptionFormat" NOT NULL DEFAULT 'PHYSICAL',
    "condition" "PrescriptionType" NOT NULL DEFAULT 'SIMPLE',
    "status" "PrescriptionStatus" NOT NULL DEFAULT 'ACTIVE',
    "patientId" UUID,
    "patientRut" VARCHAR(20) NOT NULL,
    "patientName" VARCHAR(200) NOT NULL,
    "prescriberName" VARCHAR(200) NOT NULL,
    "prescriberRut" VARCHAR(20),
    "prescriberLicense" VARCHAR(80),
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "notes" TEXT,
    "documentUrl" VARCHAR(500),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "prescriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prescription_items" (
    "id" UUID NOT NULL,
    "prescriptionId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "prescribedQuantity" INTEGER NOT NULL,
    "dispensedQuantity" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "prescription_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "health_agreements_code_key" ON "health_agreements"("code");

-- CreateIndex
CREATE INDEX "health_agreements_providerType_idx" ON "health_agreements"("providerType");

-- CreateIndex
CREATE INDEX "health_agreements_isActive_idx" ON "health_agreements"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "patients_rut_key" ON "patients"("rut");

-- CreateIndex
CREATE INDEX "patients_agreementId_idx" ON "patients"("agreementId");

-- CreateIndex
CREATE INDEX "patients_lastName_firstName_idx" ON "patients"("lastName", "firstName");

-- CreateIndex
CREATE UNIQUE INDEX "prescriptions_code_key" ON "prescriptions"("code");

-- CreateIndex
CREATE INDEX "prescriptions_patientId_idx" ON "prescriptions"("patientId");

-- CreateIndex
CREATE INDEX "prescriptions_patientRut_idx" ON "prescriptions"("patientRut");

-- CreateIndex
CREATE INDEX "prescriptions_status_idx" ON "prescriptions"("status");

-- CreateIndex
CREATE INDEX "prescriptions_expiresAt_idx" ON "prescriptions"("expiresAt");

-- CreateIndex
CREATE INDEX "prescription_items_prescriptionId_idx" ON "prescription_items"("prescriptionId");

-- CreateIndex
CREATE INDEX "prescription_items_productId_idx" ON "prescription_items"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "prescription_items_prescriptionId_productId_key" ON "prescription_items"("prescriptionId", "productId");

-- CreateIndex
CREATE INDEX "controlled_drug_records_prescriptionId_idx" ON "controlled_drug_records"("prescriptionId");

-- CreateIndex
CREATE INDEX "sales_patientId_idx" ON "sales"("patientId");

-- CreateIndex
CREATE INDEX "sales_agreementId_idx" ON "sales"("agreementId");

-- CreateIndex
CREATE INDEX "sales_prescriptionId_idx" ON "sales"("prescriptionId");

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "sales_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "sales_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "health_agreements"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "sales_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "prescriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "controlled_drug_records" ADD CONSTRAINT "controlled_drug_records_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "prescriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patients" ADD CONSTRAINT "patients_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "health_agreements"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescription_items" ADD CONSTRAINT "prescription_items_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "prescriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescription_items" ADD CONSTRAINT "prescription_items_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
