import { z } from "zod";

export const agreementProviderTypeSchema = z.enum(["ISAPRE", "INSURANCE", "OTHER"]);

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
  discountPercent: z.coerce.number().min(0).max(100),
  maxCoverageAmount: z.coerce.number().nonnegative().optional().nullable(),
  validFrom: z.coerce.date().optional().nullable(),
  validTo: z.coerce.date().optional().nullable(),
  isActive: z.boolean().default(true),
});

export const agreementUpdateSchema = agreementCreateSchema.partial();

export const agreementQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  providerType: agreementProviderTypeSchema.optional(),
  active: z.enum(["true", "false"]).optional(),
});

export const agreementValidateSchema = z.object({
  agreementId: z.string().uuid(),
  subtotal: z.coerce.number().nonnegative(),
});
