import { z } from "zod";

export const categoryCreateSchema = z.object({
  code: z.string().trim().min(2).max(50).transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2).max(150),
  description: z.string().trim().max(255).optional().nullable(),
  isActive: z.boolean().default(true),
});

export const categoryUpdateSchema = categoryCreateSchema.partial();

export const catalogQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  active: z.enum(["true", "false"]).optional(),
});

export const productTypeSchema = z.enum([
  "MEDICINE",
  "MEDICAL_DEVICE",
  "HYGIENE",
  "PERSONAL_CARE",
  "SUPPLEMENT",
  "DERMOCOSMETIC",
  "OTHER",
]);

// Condición de venta obligatoria del producto.
export const prescriptionTypeSchema = z.enum(["NONE", "SIMPLE", "RETAINED"]);

// Clasificación regulatoria de medicamentos controlados.
export const controlledDrugCategorySchema = z.enum([
  "NONE",
  "PSYCHOTROPIC",
  "NARCOTIC",
]);

export const productCreateSchema = z.object({
  // El SKU es interno y se genera automáticamente si no se envía.
  sku: z.string().trim().min(2).max(60).optional(),
  barcode: z.string().trim().max(50).optional().nullable(),
  name: z.string().trim().min(2).max(180),
  description: z.string().trim().optional().nullable(),

  productType: productTypeSchema.default("MEDICINE"),
  prescriptionType: prescriptionTypeSchema,
  controlledCategory: controlledDrugCategorySchema.default("NONE"),

  concentration: z.string().trim().max(100).optional().nullable(),
  pharmaceuticalForm: z.string().trim().max(100).optional().nullable(),
  presentation: z.string().trim().max(150).optional().nullable(),

  purchasePrice: z.coerce.number().nonnegative().optional().nullable(),
  salePrice: z.coerce.number().nonnegative(),

  minimumStock: z.coerce.number().int().nonnegative().default(0),

  // Categoría opcional: por defecto se usa "Medicamentos".
  categoryId: z.string().uuid().optional(),

  isActive: z.boolean().default(true),
});

export const productUpdateSchema = productCreateSchema.partial().extend({
  productType: productTypeSchema.optional(),
  controlledCategory: controlledDrugCategorySchema.optional(),
  minimumStock: z.coerce.number().int().nonnegative().optional(),
  isActive: z.boolean().optional(),
});

export const productsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  active: z.enum(["true", "false"]).optional(),
  categoryId: z.string().uuid().optional(),
  productType: productTypeSchema.optional(),
  prescriptionType: prescriptionTypeSchema.optional(),
  controlledCategory: controlledDrugCategorySchema.optional(),
});
