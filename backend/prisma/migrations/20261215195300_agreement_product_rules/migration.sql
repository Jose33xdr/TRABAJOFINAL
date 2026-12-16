CREATE TABLE "health_agreement_product_rules" (
    "id" UUID NOT NULL,
    "agreementId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "discountPercent" DECIMAL(5,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "health_agreement_product_rules_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "health_agreement_product_rules_agreementId_productId_key"
ON "health_agreement_product_rules"("agreementId", "productId");

CREATE INDEX "health_agreement_product_rules_productId_idx"
ON "health_agreement_product_rules"("productId");

ALTER TABLE "health_agreement_product_rules"
ADD CONSTRAINT "health_agreement_product_rules_agreementId_fkey"
FOREIGN KEY ("agreementId") REFERENCES "health_agreements"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "health_agreement_product_rules"
ADD CONSTRAINT "health_agreement_product_rules_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "products"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
