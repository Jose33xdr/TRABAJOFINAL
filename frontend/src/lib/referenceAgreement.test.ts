import { describe, expect, it } from "vitest";
import { calculateReferenceAgreement } from "./referenceAgreement";

describe("calculateReferenceAgreement", () => {
  it("uses the listed category rates and respects the four-unit limit", () => {
    const result = calculateReferenceAgreement(
      [
        {
          id: "medicine",
          category: "GENERIC_MEDICINE",
          unitPrice: 1000,
          quantity: 3,
        },
        {
          id: "supply",
          category: "MEDICAL_SUPPLY",
          unitPrice: 2000,
          quantity: 2,
        },
      ],
      "RECEIPT",
      false,
    );

    expect(result.discountedUnits).toBe(4);
    expect(result.lines.map((line) => line.discountAmount)).toEqual([600, 240]);
    expect(result.discountAmount).toBe(840);
    expect(result.totalAfterDiscount).toBe(6160);
    expect(result.lines[1].note).toMatch(/4 unidades/);
  });

  it("does not apply the reference benefit to invoices or stacked discounts", () => {
    const lines = [
      {
        id: "item",
        category: "MEDICINE" as const,
        unitPrice: 5000,
        quantity: 1,
      },
    ];

    expect(calculateReferenceAgreement(lines, "INVOICE", false).discountAmount).toBe(0);
    expect(calculateReferenceAgreement(lines, "RECEIPT", true).discountAmount).toBe(0);
  });

  it("excludes listed categories and requires explicit classification", () => {
    const result = calculateReferenceAgreement(
      [
        { id: "excluded", category: "VACCINE", unitPrice: 5000, quantity: 1 },
        { id: "unclassified", category: null, unitPrice: 1000, quantity: 1 },
      ],
      "RECEIPT",
      false,
    );

    expect(result.discountAmount).toBe(0);
    expect(result.lines[0].note).toMatch(/excluida/);
    expect(result.lines[1].note).toMatch(/clasificación/);
  });
});
