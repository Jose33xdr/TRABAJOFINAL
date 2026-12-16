import { describe, expect, it } from "vitest";
import { checkoutSchema } from "./sales.schemas.js";

const chileDate = (offsetDays = 0) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) =>
    parts.find((entry) => entry.type === type)?.value ?? "";
  const today = `${part("year")}-${part("month")}-${part("day")}`;
  const date = new Date(`${today}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
};

const checkoutInput = (prescription: Record<string, unknown> | null = {
  format: "PHYSICAL",
  issuedAt: chileDate(),
  patientRut: "11.111.111-1",
  patientName: "Juan Pérez",
  prescriberName: "Dra. María López",
}) => ({
  code: "VTA-RECETA-001",
  cashSessionId: "00000000-0000-4000-8000-000000000001",
  taxDocumentType: "RECEIPT",
  items: [
    {
      productId: "00000000-0000-4000-8000-000000000002",
      quantity: 1,
      saleCondition: "RETAINED",
    },
  ],
  payments: [{ method: "CASH", amount: 1000 }],
  ...(prescription ? { prescription } : {}),
});

describe("checkoutSchema retained prescriptions", () => {
  it("accepts a physical prescription without a folio, including S/N", () => {
    const blankFolio = checkoutSchema.safeParse(checkoutInput());
    const noNumber = checkoutSchema.safeParse(
      checkoutInput({
        format: "PHYSICAL",
        code: "S/N",
        issuedAt: chileDate(),
        patientRut: "11.111.111-1",
        patientName: "Juan Pérez",
        prescriberName: "Dra. María López",
      }),
    );

    expect(blankFolio.success).toBe(true);
    expect(noNumber.success).toBe(true);
    if (blankFolio.success) {
      expect(blankFolio.data.prescription?.code).toBeNull();
    }
    if (noNumber.success) {
      expect(noNumber.data.prescription?.code).toBeNull();
    }
  });

  it("requires a folio for an electronic prescription", () => {
    const result = checkoutSchema.safeParse(
      checkoutInput({
        format: "DIGITAL",
        issuedAt: chileDate(),
        patientRut: "11.111.111-1",
        patientName: "Juan Pérez",
        prescriberName: "Dra. María López",
      }),
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues).toContainEqual(
        expect.objectContaining({
          path: ["prescription", "code"],
          message: "El folio de la receta electrónica es obligatorio",
        }),
      );
    }
  });

  it("accepts a prescription issued exactly 30 days ago and rejects one older than 30 days", () => {
    const currentLimit = checkoutSchema.safeParse(
      checkoutInput({
        format: "PHYSICAL",
        issuedAt: chileDate(-30),
        patientRut: "11.111.111-1",
        patientName: "Juan Pérez",
        prescriberName: "Dra. María López",
      }),
    );
    const expired = checkoutSchema.safeParse(
      checkoutInput({
        format: "PHYSICAL",
        issuedAt: chileDate(-31),
        patientRut: "11.111.111-1",
        patientName: "Juan Pérez",
        prescriberName: "Dra. María López",
      }),
    );

    expect(currentLimit.success).toBe(true);
    expect(expired.success).toBe(false);
    if (!expired.success) {
      expect(expired.error.issues).toContainEqual(
        expect.objectContaining({
          path: ["prescription", "issuedAt"],
          message: "Receta vencida: supera los 30 días corridos de vigencia",
        }),
      );
    }
  });

  it("rejects a future issue date and missing retained-prescription data", () => {
    const future = checkoutSchema.safeParse(
      checkoutInput({
        format: "PHYSICAL",
        issuedAt: chileDate(1),
        patientRut: "11.111.111-1",
        patientName: "Juan Pérez",
        prescriberName: "Dra. María López",
      }),
    );
    const missing = checkoutSchema.safeParse(checkoutInput(null));

    expect(future.success).toBe(false);
    if (!future.success) {
      expect(future.error.issues).toContainEqual(
        expect.objectContaining({
          path: ["prescription", "issuedAt"],
          message: "La fecha de emisión de la receta no puede ser futura",
        }),
      );
    }
    expect(missing.success).toBe(false);
  });
});
