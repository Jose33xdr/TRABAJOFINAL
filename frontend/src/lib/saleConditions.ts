/**
 * Condición de venta obligatoria de cada producto.
 *
 * Se reutiliza el enum `PrescriptionType` del backend:
 * - NONE     → Sin receta (venta libre)
 * - SIMPLE   → Con receta simple (se muestra y se devuelve)
 * - RETAINED → Con receta retenida (requiere autorización del Químico
 *              Farmacéutico o Administrador)
 */
export type SaleCondition = "NONE" | "SIMPLE" | "RETAINED";

export const SALE_CONDITIONS: SaleCondition[] = ["NONE", "SIMPLE", "RETAINED"];

export const saleConditionLabel = (value: string | null | undefined) => {
  if (value === "RETAINED") return "Con receta retenida";
  if (value === "SIMPLE") return "Con receta simple";
  return "Sin receta";
};

export const saleConditionShortLabel = (value: string | null | undefined) => {
  if (value === "RETAINED") return "Retenida";
  if (value === "SIMPLE") return "Simple";
  return "Sin receta";
};

export const requiresValidator = (value: string | null | undefined) =>
  value === "RETAINED";

export const saleConditionOptions = SALE_CONDITIONS.map((value) => ({
  value,
  label: saleConditionLabel(value),
}));
