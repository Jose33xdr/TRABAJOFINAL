import { z } from "zod";
import { normalizeRut, validateRut } from "../../utils/rut.js";
import { prescriptionTypeSchema } from "../catalog/catalog.schemas.js";

export const paymentMethodSchema = z.enum([
  "CASH",
  "DEBIT_CARD",
  "CREDIT_CARD",
  "BANK_TRANSFER",
  "OTHER",
]);

export const taxDocumentTypeSchema = z.enum(["RECEIPT", "INVOICE"]);

const checkoutItemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.coerce.number().int().positive(),
  discountAmount: z.coerce.number().nonnegative().default(0),
  // Condición confirmada por el cajero en el modal del POS. Debe coincidir
  // con la condición registrada en el producto.
  saleCondition: prescriptionTypeSchema,
  locationId: z.string().uuid().optional().nullable(),
});

const paymentSchema = z.object({
  method: paymentMethodSchema,
  amount: z.coerce.number().positive(),
  referenceCode: z.string().trim().max(150).optional().nullable(),
});

// Password of the authenticated seller, who must be an authorized professional.
const validatorSchema = z.object({
  password: z.string().min(1).max(200),
});

const optionalRutSchema = z
  .union([
    z.literal(""),
    z
      .string()
      .trim()
      .max(20)
      .transform(normalizeRut)
      .refine(validateRut, {
        message: "RUT chileno inválido (dígito verificador incorrecto)",
      }),
  ])
  .optional()
  .nullable()
  .transform((value) => (value === "" ? null : value ?? null));

const chileanDateKey = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: string) =>
    parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
};

const prescriptionInputSchema = z
  .object({
    code: z
      .string()
      .trim()
      .max(80)
      .optional()
      .nullable()
      .transform((value) => {
        const code = value?.trim() ?? "";
        return !code || /^S\/N$/i.test(code) ? null : code;
      }),
    format: z.enum(["PHYSICAL", "DIGITAL"]),
    patientRut: z
      .string()
      .trim()
      .min(3, "El RUT de quien retira/paciente es obligatorio")
      .max(20)
      .transform(normalizeRut)
      .refine(validateRut, {
        message:
          "RUT de quien retira/paciente inválido (dígito verificador incorrecto)",
      }),
    patientName: z
      .string()
      .trim()
      .min(2, "El nombre de quien retira/paciente es obligatorio")
      .max(200),
    prescriberName: z
      .string()
      .trim()
      .min(2, "El nombre del prescriptor es obligatorio")
      .max(200),
    prescriberRut: optionalRutSchema,
    issuedAt: z.iso.date().transform((date) => new Date(`${date}T00:00:00.000Z`)),
    notes: z.string().trim().max(500).optional().nullable(),
    documentKey: z.string().trim().max(500).optional().nullable(),
  })
  .superRefine((prescription, context) => {
    if (prescription.format === "DIGITAL" && !prescription.code) {
      context.addIssue({
        code: "custom",
        path: ["code"],
        message: "El folio de la receta electrónica es obligatorio",
      });
    }

    const issuedDate = prescription.issuedAt.toISOString().slice(0, 10);
    const today = chileanDateKey(new Date());
    if (issuedDate > today) {
      context.addIssue({
        code: "custom",
        path: ["issuedAt"],
        message: "La fecha de emisión de la receta no puede ser futura",
      });
      return;
    }

    const daysOld =
      (Date.parse(`${today}T00:00:00.000Z`) - prescription.issuedAt.getTime()) /
      86_400_000;
    if (daysOld > 30) {
      context.addIssue({
        code: "custom",
        path: ["issuedAt"],
        message: "Receta vencida: supera los 30 días corridos de vigencia",
      });
    }
  });

export const checkoutSchema = z.object({
  code: z.string().trim().min(3).max(100),
  cashSessionId: z.string().uuid(),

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
  customerName: z.string().trim().max(200).optional().nullable(),

  customerBusinessName: z.string().trim().max(200).optional().nullable(),
  customerBusinessActivity: z.string().trim().max(200).optional().nullable(),
  customerAddress: z.string().trim().max(255).optional().nullable(),

  notes: z.string().trim().optional().nullable(),

  taxRate: z.coerce.number().min(0).max(100).default(19),
  taxDocumentType: taxDocumentTypeSchema.default("RECEIPT"),

  items: z.array(checkoutItemSchema).min(1),
  payments: z.array(paymentSchema).min(1),

  agreementId: z.string().uuid().optional().nullable(),

  validator: validatorSchema.optional().nullable(),
  prescription: prescriptionInputSchema.optional().nullable(),
}).superRefine((input, context) => {
  const hasRetainedItems = input.items.some(
    (item) => item.saleCondition === "RETAINED",
  );
  if (hasRetainedItems && !input.prescription) {
    context.addIssue({
      code: "custom",
      path: ["prescription"],
      message: "Los datos de la receta son obligatorios para dispensar este medicamento",
    });
  }
});

export const salesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  status: z.enum(["DRAFT", "COMPLETED", "CANCELLED", "REFUNDED"]).optional(),
  sellerId: z.string().uuid().optional(),
  cashSessionId: z.string().uuid().optional(),
  condition: prescriptionTypeSchema.optional(),
  documentType: taxDocumentTypeSchema.optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export const cancelSaleSchema = z.object({
  reason: z.string().trim().min(3).max(255),
});
