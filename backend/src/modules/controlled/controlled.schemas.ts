import { z } from "zod";
import { controlledDrugCategorySchema } from "../catalog/catalog.schemas.js";

export const controlledQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  productId: z.string().uuid().optional(),
  batchId: z.string().uuid().optional(),
  movementType: z
    .enum([
      "PURCHASE_RECEIPT",
      "DISPENSATION",
      "RETURN",
      "ADJUSTMENT_IN",
      "ADJUSTMENT_OUT",
      "DESTRUCTION",
    ])
    .optional(),
  status: z.enum(["ACTIVE", "CANCELLED"]).optional(),
  controlledCategory: controlledDrugCategorySchema.optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});
