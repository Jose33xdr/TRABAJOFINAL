INSERT INTO "health_agreements" (
  "id", "code", "name", "providerType", "description", "discountPercent",
  "maxCoverageAmount", "requiresRutValidation", "validFrom", "validTo",
  "isActive", "createdAt", "updatedAt"
) VALUES
  (gen_random_uuid(), 'FONASA', 'FONASA', 'PUBLIC_INSURANCE', 'Catálogo referencial. Descuento inicial 0%; configura solo condiciones comerciales verificadas.', 0, NULL, false, NULL, NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'ISAPRE-COLMENA', 'Isapre Colmena', 'ISAPRE', 'Catálogo referencial. Descuento inicial 0%; configura solo condiciones comerciales verificadas.', 0, NULL, false, NULL, NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'ISAPRE-CRUZBLANCA', 'Isapre CruzBlanca', 'ISAPRE', 'Catálogo referencial. Descuento inicial 0%; configura solo condiciones comerciales verificadas.', 0, NULL, false, NULL, NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'ISAPRE-BANMEDICA', 'Isapre Banmédica', 'ISAPRE', 'Catálogo referencial. Descuento inicial 0%; configura solo condiciones comerciales verificadas.', 0, NULL, false, NULL, NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'ISAPRE-CONSALUD', 'Isapre Consalud', 'ISAPRE', 'Catálogo referencial. Descuento inicial 0%; configura solo condiciones comerciales verificadas.', 0, NULL, false, NULL, NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'ISAPRE-NUEVAMASVIDA', 'Isapre Nueva Masvida', 'ISAPRE', 'Catálogo referencial. Descuento inicial 0%; configura solo condiciones comerciales verificadas.', 0, NULL, false, NULL, NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'ISAPRE-VIDATRES', 'Isapre Vida Tres', 'ISAPRE', 'Catálogo referencial. Descuento inicial 0%; configura solo condiciones comerciales verificadas.', 0, NULL, false, NULL, NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'ISAPRE-ESENCIAL', 'Isapre Esencial', 'ISAPRE', 'Catálogo referencial. Descuento inicial 0%; configura solo condiciones comerciales verificadas.', 0, NULL, false, NULL, NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'CAPREDENA', 'CAPREDENA', 'ARMED_FORCES', 'Catálogo referencial. Descuento inicial 0%; configura solo condiciones comerciales verificadas.', 0, NULL, false, NULL, NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'DIPRECA', 'DIPRECA', 'ARMED_FORCES', 'Catálogo referencial. Descuento inicial 0%; configura solo condiciones comerciales verificadas.', 0, NULL, false, NULL, NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'CAJA-LOS-ANDES', 'Caja Los Andes', 'COMPENSATION_FUND', 'Catálogo referencial. Descuento inicial 0%; configura solo condiciones comerciales verificadas.', 0, NULL, false, NULL, NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'CAJA-LA-ARAUCANA', 'Caja La Araucana', 'COMPENSATION_FUND', 'Catálogo referencial. Descuento inicial 0%; configura solo condiciones comerciales verificadas.', 0, NULL, false, NULL, NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'CAJA-LOS-HEROES', 'Caja Los Héroes', 'COMPENSATION_FUND', 'Catálogo referencial. Descuento inicial 0%; configura solo condiciones comerciales verificadas.', 0, NULL, false, NULL, NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'CAJA-18-SEPTIEMBRE', 'Caja 18 de Septiembre', 'COMPENSATION_FUND', 'Catálogo referencial. Descuento inicial 0%; configura solo condiciones comerciales verificadas.', 0, NULL, false, NULL, NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'SEGURO-COMPLEMENTARIO', 'Seguro Complementario', 'INSURANCE', 'Catálogo referencial. Descuento inicial 0%; configura solo condiciones comerciales verificadas.', 0, NULL, false, NULL, NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'SEGURO-METLIFE', 'Seguro Complementario MetLife', 'INSURANCE', 'Catálogo referencial. Descuento inicial 0%; configura solo condiciones comerciales verificadas.', 0, NULL, false, NULL, NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'SEGURO-BUPA', 'Seguro Complementario Bupa', 'INSURANCE', 'Catálogo referencial. Descuento inicial 0%; configura solo condiciones comerciales verificadas.', 0, NULL, false, NULL, NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'SEGURO-CONSORCIO', 'Seguro Complementario Consorcio', 'INSURANCE', 'Catálogo referencial. Descuento inicial 0%; configura solo condiciones comerciales verificadas.', 0, NULL, false, NULL, NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'PARTICULAR', 'Particular / Sin convenio', 'PRIVATE', 'Venta particular sin convenio; descuento 0%.', 0, NULL, false, NULL, NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO NOTHING;

DELETE FROM "health_agreements" AS agreement
WHERE agreement."code" IN ('CONVENIO-PENDIENTE', 'DCCONVENIOSALUD')
  AND NOT EXISTS (
    SELECT 1 FROM "sales" AS sale
    WHERE sale."agreementId" = agreement."id"
  )
  AND NOT EXISTS (
    SELECT 1 FROM "patients" AS patient
    WHERE patient."agreementId" = agreement."id"
  );

UPDATE "health_agreements" AS agreement
SET "isActive" = false, "updatedAt" = CURRENT_TIMESTAMP
WHERE agreement."code" IN ('CONVENIO-PENDIENTE', 'DCCONVENIOSALUD')
  AND (
    EXISTS (
      SELECT 1 FROM "sales" AS sale
      WHERE sale."agreementId" = agreement."id"
    )
    OR EXISTS (
      SELECT 1 FROM "patients" AS patient
      WHERE patient."agreementId" = agreement."id"
    )
  );
