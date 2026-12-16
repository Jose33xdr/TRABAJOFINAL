INSERT INTO "categories" (
  "id", "code", "name", "description", "isActive", "createdAt", "updatedAt"
) VALUES
  (
    gen_random_uuid(),
    'CONVENIO_GENERICO',
    'Genéricos y bioequivalentes',
    'Asigna esta categoría solo tras verificar el principio activo y la condición del producto.',
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  ),
  (
    gen_random_uuid(),
    'CONVENIO_MARCA',
    'Medicamentos de marca',
    'Asigna esta categoría según la marca comercial verificada del producto.',
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  )
ON CONFLICT DO NOTHING;

UPDATE "health_agreements"
SET
  "discountPercent" = 0,
  "maxCoverageAmount" = NULL,
  "monthlyCoverageLimit" = CASE
    WHEN "code" LIKE 'SEGURO-%' THEN 20000
    ELSE NULL
  END,
  "requiresRutValidation" = ("code" <> 'PARTICULAR'),
  "isActive" = CASE
    WHEN "code" IN (
      'CAJA-18-SEPTIEMBRE',
      'CAJA-LA-ARAUCANA',
      'CAJA-LOS-ANDES',
      'CAJA-LOS-HEROES',
      'ISAPRE-BANMEDICA',
      'ISAPRE-COLMENA',
      'ISAPRE-CONSALUD',
      'ISAPRE-CRUZBLANCA',
      'ISAPRE-ESENCIAL',
      'ISAPRE-NUEVAMASVIDA',
      'ISAPRE-VIDATRES',
      'FONASA',
      'PARTICULAR'
    ) THEN true
    ELSE false
  END,
  "description" = CASE
    WHEN "code" = 'PARTICULAR'
      THEN 'Venta particular sin convenio; 0% y sin validación de RUT.'
    WHEN "code" LIKE 'SEGURO-%'
      THEN 'Configuración de venta directa indicada por la farmacia; verificar condiciones de póliza antes de activar.'
    WHEN "code" IN ('CAPREDENA', 'DIPRECA')
      THEN 'Pendiente de verificación del convenio institucional.'
    ELSE 'Reglas de venta directa configuradas por categoría; confirmar condiciones comerciales aplicables.'
  END,
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "code" IN (
  'CAJA-18-SEPTIEMBRE',
  'CAJA-LA-ARAUCANA',
  'CAJA-LOS-ANDES',
  'CAJA-LOS-HEROES',
  'ISAPRE-BANMEDICA',
  'ISAPRE-COLMENA',
  'ISAPRE-CONSALUD',
  'ISAPRE-CRUZBLANCA',
  'ISAPRE-ESENCIAL',
  'ISAPRE-NUEVAMASVIDA',
  'ISAPRE-VIDATRES',
  'CAPREDENA',
  'DIPRECA',
  'FONASA',
  'SEGURO-COMPLEMENTARIO',
  'SEGURO-BUPA',
  'SEGURO-CONSORCIO',
  'SEGURO-METLIFE',
  'PARTICULAR'
);

UPDATE "health_agreements" AS agreement
SET "isActive" = false, "updatedAt" = CURRENT_TIMESTAMP
WHERE agreement."isActive" = true
  AND NOT EXISTS (
    SELECT 1
    FROM "health_agreement_product_rules" AS rule
    WHERE rule."agreementId" = agreement."id"
  )
  AND agreement."code" NOT IN (
    'CAJA-18-SEPTIEMBRE',
    'CAJA-LA-ARAUCANA',
    'CAJA-LOS-ANDES',
    'CAJA-LOS-HEROES',
    'ISAPRE-BANMEDICA',
    'ISAPRE-COLMENA',
    'ISAPRE-CONSALUD',
    'ISAPRE-CRUZBLANCA',
    'ISAPRE-ESENCIAL',
    'ISAPRE-NUEVAMASVIDA',
    'ISAPRE-VIDATRES',
    'CAPREDENA',
    'DIPRECA',
    'FONASA',
    'SEGURO-COMPLEMENTARIO',
    'SEGURO-BUPA',
    'SEGURO-CONSORCIO',
    'SEGURO-METLIFE',
    'PARTICULAR'
  );

WITH rule_seed("agreementCode", "categoryCode", "discountPercent", "requiresRutValidation", "maxCoverageAmount") AS (
  VALUES
    ('CAJA-18-SEPTIEMBRE', 'CONVENIO_GENERICO', 15.00, true, NULL),
    ('CAJA-18-SEPTIEMBRE', 'CONVENIO_MARCA', 10.00, true, NULL),
    ('CAJA-LA-ARAUCANA', 'CONVENIO_GENERICO', 15.00, true, NULL),
    ('CAJA-LA-ARAUCANA', 'CONVENIO_MARCA', 10.00, true, NULL),
    ('CAJA-LOS-ANDES', 'CONVENIO_GENERICO', 15.00, true, NULL),
    ('CAJA-LOS-ANDES', 'CONVENIO_MARCA', 10.00, true, NULL),
    ('CAJA-LOS-HEROES', 'CONVENIO_GENERICO', 15.00, true, NULL),
    ('CAJA-LOS-HEROES', 'CONVENIO_MARCA', 10.00, true, NULL),
    ('ISAPRE-BANMEDICA', 'CONVENIO_GENERICO', 15.00, true, NULL),
    ('ISAPRE-BANMEDICA', 'CONVENIO_MARCA', 10.00, true, NULL),
    ('ISAPRE-COLMENA', 'CONVENIO_GENERICO', 15.00, true, NULL),
    ('ISAPRE-COLMENA', 'CONVENIO_MARCA', 10.00, true, NULL),
    ('ISAPRE-CONSALUD', 'CONVENIO_GENERICO', 15.00, true, NULL),
    ('ISAPRE-CONSALUD', 'CONVENIO_MARCA', 10.00, true, NULL),
    ('ISAPRE-CRUZBLANCA', 'CONVENIO_GENERICO', 15.00, true, NULL),
    ('ISAPRE-CRUZBLANCA', 'CONVENIO_MARCA', 10.00, true, NULL),
    ('ISAPRE-ESENCIAL', 'CONVENIO_GENERICO', 15.00, true, NULL),
    ('ISAPRE-ESENCIAL', 'CONVENIO_MARCA', 10.00, true, NULL),
    ('ISAPRE-NUEVAMASVIDA', 'CONVENIO_GENERICO', 15.00, true, NULL),
    ('ISAPRE-NUEVAMASVIDA', 'CONVENIO_MARCA', 10.00, true, NULL),
    ('ISAPRE-VIDATRES', 'CONVENIO_GENERICO', 15.00, true, NULL),
    ('ISAPRE-VIDATRES', 'CONVENIO_MARCA', 10.00, true, NULL),
    ('CAPREDENA', 'CONVENIO_GENERICO', 15.00, true, NULL),
    ('CAPREDENA', 'CONVENIO_MARCA', 10.00, true, NULL),
    ('DIPRECA', 'CONVENIO_GENERICO', 15.00, true, NULL),
    ('DIPRECA', 'CONVENIO_MARCA', 10.00, true, NULL),
    ('FONASA', 'CONVENIO_GENERICO', 10.00, true, NULL),
    ('SEGURO-COMPLEMENTARIO', 'CONVENIO_GENERICO', 15.00, true, NULL),
    ('SEGURO-COMPLEMENTARIO', 'CONVENIO_MARCA', 10.00, true, NULL),
    ('SEGURO-BUPA', 'CONVENIO_GENERICO', 15.00, true, NULL),
    ('SEGURO-BUPA', 'CONVENIO_MARCA', 10.00, true, NULL),
    ('SEGURO-CONSORCIO', 'CONVENIO_GENERICO', 15.00, true, NULL),
    ('SEGURO-CONSORCIO', 'CONVENIO_MARCA', 10.00, true, NULL),
    ('SEGURO-METLIFE', 'CONVENIO_GENERICO', 15.00, true, NULL),
    ('SEGURO-METLIFE', 'CONVENIO_MARCA', 10.00, true, NULL),
    ('PARTICULAR', 'CONVENIO_GENERICO', 0.00, false, NULL),
    ('PARTICULAR', 'CONVENIO_MARCA', 0.00, false, NULL)
)
INSERT INTO "health_agreement_product_rules" (
  "id", "agreementId", "productId", "categoryId", "discountPercent",
  "maxCoverageAmount", "requiresRutValidation", "createdAt", "updatedAt"
)
SELECT
  gen_random_uuid(),
  agreement."id",
  NULL,
  category."id",
  rule_seed."discountPercent",
  rule_seed."maxCoverageAmount"::DECIMAL(14,2),
  rule_seed."requiresRutValidation",
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM rule_seed
JOIN "health_agreements" AS agreement
  ON agreement."code" = rule_seed."agreementCode"
JOIN "categories" AS category
  ON category."code" = rule_seed."categoryCode"
ON CONFLICT ("agreementId", "categoryId")
DO UPDATE SET
  "discountPercent" = EXCLUDED."discountPercent",
  "maxCoverageAmount" = EXCLUDED."maxCoverageAmount",
  "requiresRutValidation" = EXCLUDED."requiresRutValidation",
  "updatedAt" = CURRENT_TIMESTAMP;
