import { z } from "zod";
import { normalizeRut, validateRut } from "../../utils/rut.js";

export const agreementProviderTypeSchema = z.enum([
  "PUBLIC_INSURANCE",
  "ISAPRE",
  "ARMED_FORCES",
  "COMPENSATION_FUND",
  "INSURANCE",
  "PRIVATE",
  "OTHER",
]);

export const agreementCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(50)
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2).max(160),
  providerType: agreementProviderTypeSchema,
  description: z.string().trim().max(255).optional().nullable(),
  discountPercent: z.coerce.number().min(0).max(20).default(0),
  maxCoverageAmount: z.coerce.number().nonnegative().optional().nullable(),
  monthlyCoverageLimit: z.coerce.number().nonnegative().optional().nullable(),
  requiresRutValidation: z.boolean().default(false),
  validFrom: z.coerce.date().optional().nullable(),
  validTo: z.coerce.date().optional().nullable(),
  isActive: z.boolean().default(false),
});

export const agreementUpdateSchema = agreementCreateSchema.partial();

export const agreementProductRuleSchema = z
  .object({
    productId: z.string().uuid().optional().nullable(),
    categoryId: z.string().uuid().optional().nullable(),
    discountPercent: z.coerce.number().min(0).max(20),
    maxCoverageAmount: z.coerce.number().nonnegative().optional().nullable(),
    requiresRutValidation: z.boolean().default(false),
  })
  .refine(
    (rule) => Boolean(rule.productId) !== Boolean(rule.categoryId),
    "Cada regla debe apuntar a un producto o a una categoría, pero no a ambos",
  );

export const agreementProductRulesSchema = z.object({
  rules: z.array(agreementProductRuleSchema).max(1000),
});

export const agreementQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  providerType: agreementProviderTypeSchema.optional(),
  active: z.enum(["true", "false"]).optional(),
});

export const agreementQuoteSchema = z.object({
  agreementId: z.string().uuid(),
  customerRut: z
    .string()
    .trim()
    .max(20)
    .transform(normalizeRut)
    .refine(validateRut, {
      message: "RUT chileno inválido (dígito verificador incorrecto)",
    })
    .optional()
    .nullable(),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        quantity: z.coerce.number().int().positive(),
        discountAmount: z.coerce.number().nonnegative().default(0),
      }),
    )
    .min(1),
});
