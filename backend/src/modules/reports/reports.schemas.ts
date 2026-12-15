import { z } from "zod";

import { prescriptionTypeSchema } from "../catalog/catalog.schemas.js";

/**
 * Presets de rango de fechas exigidos por el módulo de reportes.
 * El usuario debe elegir siempre un rango; nunca se exporta el histórico
 * completo por defecto.
 */
export const dateRangePresetSchema = z.enum([
  "today",
  "last7",
  "currentMonth",
  "last30",
  "custom",
]);

const optionalDate = z.preprocess(
  (value) => (value === "" || value === null ? undefined : value),
  z.coerce.date().optional(),
);

export const dateRangeQuerySchema = z.object({
  range: dateRangePresetSchema.optional(),
  from: optionalDate,
  to: optionalDate,
});

export type DateRangeQuery = z.infer<typeof dateRangeQuerySchema>;

export type ResolvedDateRange = {
  key: string;
  label: string;
  from: Date | null;
  to: Date | null;
};

const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);

const endOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);

export const formatRangeDate = (date: Date | null) =>
  date
    ? `${String(date.getDate()).padStart(2, "0")}-${String(
        date.getMonth() + 1,
      ).padStart(2, "0")}-${date.getFullYear()}`
    : "sin límite";

/**
 * Convierte el preset (o las fechas manuales) en un rango concreto y en la
 * etiqueta que se imprime en el encabezado del PDF/Excel.
 */
export const resolveDateRange = (query: DateRangeQuery): ResolvedDateRange => {
  if (query.from || query.to) {
    const from = query.from ? startOfDay(query.from) : null;
    const to = query.to ? endOfDay(query.to) : null;

    return {
      key: "custom",
      label: `${formatRangeDate(from)} a ${formatRangeDate(to)} (Personalizado)`,
      from,
      to,
    };
  }

  const now = new Date();

  switch (query.range) {
    case "today": {
      const from = startOfDay(now);
      const to = endOfDay(now);
      return {
        key: "today",
        label: `${formatRangeDate(from)} (Hoy)`,
        from,
        to,
      };
    }
    case "last7": {
      const start = new Date(now);
      start.setDate(start.getDate() - 6);
      const from = startOfDay(start);
      const to = endOfDay(now);
      return {
        key: "last7",
        label: `${formatRangeDate(from)} a ${formatRangeDate(to)} (Últimos 7 días)`,
        from,
        to,
      };
    }
    case "currentMonth": {
      const from = startOfDay(new Date(now.getFullYear(), now.getMonth(), 1));
      const to = endOfDay(new Date(now.getFullYear(), now.getMonth() + 1, 0));
      return {
        key: "currentMonth",
        label: `${formatRangeDate(from)} a ${formatRangeDate(to)} (Mes actual)`,
        from,
        to,
      };
    }
    default: {
      const start = new Date(now);
      start.setDate(start.getDate() - 29);
      const from = startOfDay(start);
      const to = endOfDay(now);
      return {
        key: "last30",
        label: `${formatRangeDate(from)} a ${formatRangeDate(to)} (Últimos 30 días)`,
        from,
        to,
      };
    }
  }
};

export const getConditionLabel = (value: string | null | undefined) =>
  value === "RETAINED"
    ? "Con receta retenida"
    : value === "SIMPLE"
      ? "Con receta simple"
      : "Sin receta";

export const getDocumentTypeLabel = (value: string | null | undefined) =>
  value === "INVOICE" ? "Factura" : "Boleta";

export const salesReportQuerySchema = dateRangeQuerySchema.extend({
  condition: prescriptionTypeSchema.optional(),
  sellerId: z.string().uuid().optional(),
  documentType: z.enum(["RECEIPT", "INVOICE"]).optional(),
});

export type SalesReportQuery = z.infer<typeof salesReportQuerySchema>;

export const periodQuerySchema = dateRangeQuerySchema;

export const auditQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  module: z.string().trim().optional(),
  action: z
    .enum([
      "CREATE",
      "READ",
      "UPDATE",
      "DELETE",
      "LOGIN",
      "LOGOUT",
      "LOGIN_FAILED",
      "EXPORT",
      "PRINT",
      "APPROVE",
      "CANCEL",
      "OTHER",
    ])
    .optional(),
  userId: z.string().uuid().optional(),
  from: optionalDate,
  to: optionalDate,
  search: z.string().trim().optional(),
});

export type AuditQuery = z.infer<typeof auditQuerySchema>;
