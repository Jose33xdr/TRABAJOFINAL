import { describe, expect, it } from "vitest";
import { calculateAgreementCoverage } from "./agreements.service.js";

describe("calculateAgreementCoverage", () => {
  const now = new Date("2026-12-15T12:00:00Z");

  it("aplica descuento porcentual sin tope", () => {
    const result = calculateAgreementCoverage(
      {
        name: "Isapre Demo",
        isActive: true,
        validFrom: new Date("2026-01-01T00:00:00Z"),
        validTo: new Date("2026-12-31T23:59:59Z"),
        discountPercent: 20,
        maxCoverageAmount: null,
      },
      10000,
      now,
    );

    expect(result.appliedDiscount).toBe(2000);
  });

  it("respeta el tope máximo de cobertura", () => {
    const result = calculateAgreementCoverage(
      {
        name: "Seguro Tope",
        isActive: true,
        validFrom: null,
        validTo: null,
        discountPercent: 50,
        maxCoverageAmount: 3000,
      },
      10000,
      now,
    );

    expect(result.appliedDiscount).toBe(3000);
  });

  it("rechaza convenios inactivos o vencidos", () => {
    expect(() =>
      calculateAgreementCoverage(
        {
          name: "Inactivo",
          isActive: false,
          validFrom: null,
          validTo: null,
          discountPercent: 10,
          maxCoverageAmount: null,
        },
        5000,
        now,
      ),
    ).toThrow(/inactivo/i);

    expect(() =>
      calculateAgreementCoverage(
        {
          name: "Vencido",
          isActive: true,
          validFrom: null,
          validTo: new Date("2026-12-01T00:00:00Z"),
          discountPercent: 10,
          maxCoverageAmount: null,
        },
        5000,
        now,
      ),
    ).toThrow(/vencido/i);
  });
});
