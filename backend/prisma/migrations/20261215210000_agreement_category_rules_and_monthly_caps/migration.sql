ALTER TABLE "health_agreements"
ADD COLUMN "monthlyCoverageLimit" DECIMAL(14,2);

ALTER TABLE "health_agreements"
ALTER COLUMN "isActive" SET DEFAULT false;

ALTER TABLE "health_agreement_product_rules"
ALTER COLUMN "productId" DROP NOT NULL;

ALTER TABLE "health_agreement_product_rules"
ADD COLUMN "categoryId" UUID,
ADD COLUMN "maxCoverageAmount" DECIMAL(14,2),
ADD COLUMN "requiresRutValidation" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "health_agreement_product_rules"
ADD CONSTRAINT "health_agreement_product_rules_categoryId_fkey"
FOREIGN KEY ("categoryId") REFERENCES "categories"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "health_agreement_product_rules"
ADD CONSTRAINT "health_agreement_product_rules_target_check"
CHECK (
  ("productId" IS NOT NULL AND "categoryId" IS NULL)
  OR ("productId" IS NULL AND "categoryId" IS NOT NULL)
);

CREATE UNIQUE INDEX "health_agreement_product_rules_agreementId_categoryId_key"
ON "health_agreement_product_rules"("agreementId", "categoryId");

CREATE INDEX "health_agreement_product_rules_categoryId_idx"
ON "health_agreement_product_rules"("categoryId");
