import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    healthAgreement: {
      findUnique: vi.fn(),
      delete: vi.fn(),
      updateMany: vi.fn(),
    },
    healthAgreementProductRule: {
      count: vi.fn(),
    },
    sale: {
      aggregate: vi.fn(),
      count: vi.fn(),
    },
    patient: { count: vi.fn() },
  },
}));

vi.mock("../../config/prisma.js", () => ({ prisma: mockPrisma }));

const {
  activateAllAgreements,
  calculateAgreementLineDiscounts,
  deleteAgreement,
  getChileanMonthBounds,
  getMonthlyAgreementDiscountUsed,
} = await import("./agreements.service.js");

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.healthAgreement.findUnique.mockResolvedValue({
    id: "agreement-1",
  });
  mockPrisma.sale.count.mockResolvedValue(0);
  mockPrisma.sale.aggregate.mockResolvedValue({
    _sum: { agreementDiscountAmount: 12500 },
  });
  mockPrisma.patient.count.mockResolvedValue(0);
});

describe("calculateAgreementLineDiscounts", () => {
  const agreement = {
    name: "Convenio de prueba",
    isActive: true,
    validFrom: null,
    validTo: null,
    maxCoverageAmount: null,
    requiresRutValidation: false,
    productRules: [
      {
        id: "category-generic",
        productId: null,
        categoryId: "category-generic",
        discountPercent: 15,
        maxCoverageAmount: 250,
        requiresRutValidation: true,
      },
      {
        id: "product-specific",
        productId: "product-1",
        categoryId: null,
        discountPercent: 5,
        maxCoverageAmount: null,
        requiresRutValidation: false,
      },
    ],
  };

  it("applies product rules before category rules and enforces each rule cap", () => {
    const result = calculateAgreementLineDiscounts(agreement, [
      { productId: "product-1", categoryId: "category-generic", lineTotal: 1000 },
      { productId: "product-2", categoryId: "category-generic", lineTotal: 1000 },
      { productId: "product-3", categoryId: "other", lineTotal: 1000 },
    ]);

    expect(result.lineDiscounts).toEqual([50, 150, 0]);
    expect(result.totalDiscount).toBe(200);
    expect(result.requiresRutValidation).toBe(true);
  });

  it("caps a sale across all eligible lines and the remaining monthly allowance", () => {
    const result = calculateAgreementLineDiscounts(
      { ...agreement, maxCoverageAmount: 175 },
      [
        { productId: "product-1", categoryId: "category-generic", lineTotal: 1000 },
        { productId: "product-2", categoryId: "category-generic", lineTotal: 1000 },
      ],
      100,
    );

    expect(result.totalDiscount).toBe(100);
    expect(result.lineDiscounts.reduce((sum, amount) => sum + amount, 0)).toBe(
      result.totalDiscount,
    );
  });

  it("rejects inactive agreements", () => {
    expect(() =>
      calculateAgreementLineDiscounts(
        { ...agreement, isActive: false },
        [{ productId: "product-1", categoryId: "category-generic", lineTotal: 1000 }],
      ),
    ).toThrow(/inactivo/i);
  });
});

describe("monthly agreement cap helpers", () => {
  it("uses Chile calendar-month bounds and sums completed agreement discounts", async () => {
    const now = new Date("2026-12-15T16:00:00.000Z");
    const bounds = getChileanMonthBounds(now);
    const used = await getMonthlyAgreementDiscountUsed(
      mockPrisma,
      "agreement-1",
      "11111111-1",
      now,
    );

    expect(bounds.start.toISOString()).toBe("2026-12-01T03:00:00.000Z");
    expect(bounds.end.toISOString()).toBe("2027-01-01T03:00:00.000Z");
    expect(used).toBe(12500);
    expect(mockPrisma.sale.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          agreementId: "agreement-1",
          customerRut: "11111111-1",
          status: "COMPLETED",
          saleDate: { gte: bounds.start, lt: bounds.end },
        }),
      }),
    );
  });
});

describe("activateAllAgreements", () => {
  it("activates only inactive agreements that have at least one rule", async () => {
    mockPrisma.healthAgreement.updateMany.mockResolvedValue({ count: 3 });

    await expect(activateAllAgreements()).resolves.toEqual({ activatedCount: 3 });
    expect(mockPrisma.healthAgreement.updateMany).toHaveBeenCalledWith({
      where: {
        isActive: false,
        productRules: { some: {} },
      },
      data: { isActive: true },
    });
  });
});

describe("deleteAgreement", () => {
  it("allows deletion only when no sales or patients reference the agreement", async () => {
    await deleteAgreement("agreement-1");

    expect(mockPrisma.healthAgreement.delete).toHaveBeenCalledWith({
      where: { id: "agreement-1" },
    });

    mockPrisma.sale.count.mockResolvedValue(1);
    await expect(deleteAgreement("agreement-1")).rejects.toThrow(
      /ventas o pacientes asociados/i,
    );
    expect(mockPrisma.healthAgreement.delete).toHaveBeenCalledTimes(1);
  });
});
