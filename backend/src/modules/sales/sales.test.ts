import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../utils/ApiError.js";

const mockTx = {
  $queryRaw: vi.fn(),
  cashSession: {
    findUnique: vi.fn(),
  },
  healthAgreement: {
    findUnique: vi.fn(),
  },
  product: {
    findMany: vi.fn(),
  },
  inventoryStock: {
    findMany: vi.fn(),
    updateMany: vi.fn(),
    findUnique: vi.fn(),
    upsert: vi.fn(),
  },
  sale: {
    aggregate: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    findUnique: vi.fn(),
    updateMany: vi.fn(),
    findUniqueOrThrow: vi.fn(),
  },
  saleItem: {
    create: vi.fn(),
  },
  saleItemBatch: {
    create: vi.fn(),
  },
  inventoryMovement: {
    create: vi.fn(),
    findMany: vi.fn(),
  },
  batch: {
    findUnique: vi.fn(),
  },
  controlledDrugRecord: {
    create: vi.fn(),
    findFirst: vi.fn(),
    update: vi.fn(),
  },
  prescription: {
    findUnique: vi.fn(),
    create: vi.fn(),
  },
  payment: {
    create: vi.fn(),
  },
  cashMovement: {
    create: vi.fn(),
  },
  taxDocument: {
    create: vi.fn(),
  },
};

const mockPrisma = {
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
  product: {
    findMany: vi.fn(),
  },
  user: {
    findUnique: vi.fn(),
  },
};

vi.mock("../../config/prisma.js", () => ({
  prisma: mockPrisma,
}));

vi.mock("../../services/expiration.service.js", () => ({
  processExpiredBatches: vi.fn(async () => ({
    processedBatches: 0,
    removedUnits: 0,
    skipped: true,
  })),
}));

vi.mock("../../utils/password.js", () => ({
  verifyPassword: vi.fn(async () => true),
}));

const { cancelSale, checkout } = await import("./sales.service.js");

const stockFor = (quantity: number, daysToExpire: number) => ({
  batchId: "batch-early",
  locationId: "loc-pos",
  quantity,
  reservedQuantity: 0,
  batch: {
    id: "batch-early",
    expirationDate: new Date(Date.now() + daysToExpire * 86400000),
    purchasePrice: 900,
  },
});

describe("Sales Service (src/modules/sales/sales.service.ts)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTx.cashSession.findUnique.mockResolvedValue({
      id: "sess-open",
      status: "OPEN",
    });
    mockTx.sale.create.mockResolvedValue({ id: "sale-1", code: "VTA-001" });
    mockTx.saleItem.create.mockResolvedValue({ id: "sitem-1" });
    mockTx.inventoryStock.updateMany.mockResolvedValue({ count: 1 });
    mockTx.inventoryStock.findUnique.mockResolvedValue({
      quantity: 5,
      reservedQuantity: 0,
    });
    mockTx.sale.findUnique.mockResolvedValue({
      id: "sale-1",
      code: "VTA-001",
      status: "COMPLETED",
      totalAmount: 10000,
    });
    mockTx.batch.findUnique.mockResolvedValue({
      isBlocked: false,
      expirationDate: new Date(Date.now() + 30 * 86400000),
    });
  });

  it("vende un producto sin receta aplicando descuento atómico de stock por lote (FEFO)", async () => {
    mockPrisma.product.findMany.mockResolvedValue([
      {
        id: "prod-1",
        name: "Paracetamol 500mg",
        salePrice: 2000,
        prescriptionType: "NONE",
        isActive: true,
      },
    ]);

    mockTx.inventoryStock.findMany.mockResolvedValue([
      stockFor(3, 15),
      {
        batchId: "batch-later",
        locationId: "loc-pos",
        quantity: 10,
        reservedQuantity: 0,
        batch: {
          id: "batch-later",
          expirationDate: new Date(Date.now() + 90 * 86400000),
          purchasePrice: 950,
        },
      },
    ]);

    const result = await checkout("seller-1", {
      code: "VTA-001",
      cashSessionId: "sess-open",
      taxRate: 19,
      taxDocumentType: "RECEIPT",
      items: [
        {
          productId: "prod-1",
          quantity: 5,
          discountAmount: 0,
          saleCondition: "NONE",
        },
      ],
      payments: [{ method: "CASH", amount: 10000 }],
    });

    expect(result?.status).toBe("COMPLETED");
    expect(mockTx.inventoryStock.updateMany).toHaveBeenCalledTimes(2);
    expect(mockTx.inventoryStock.updateMany).toHaveBeenNthCalledWith(1, {
      where: {
        batchId: "batch-early",
        locationId: "loc-pos",
        quantity: { gte: 3 },
      },
      data: { quantity: { decrement: 3 } },
    });
    expect(mockTx.inventoryStock.updateMany).toHaveBeenNthCalledWith(2, {
      where: {
        batchId: "batch-later",
        locationId: "loc-pos",
        quantity: { gte: 2 },
      },
      data: { quantity: { decrement: 2 } },
    });
    expect(mockTx.controlledDrugRecord.create).not.toHaveBeenCalled();
  });

  it("aplica reglas por categoría en cada línea de la venta", async () => {
    mockPrisma.product.findMany.mockResolvedValue([
      {
        id: "prod-agreement",
        name: "Medicamento con convenio",
        salePrice: 2000,
        prescriptionType: "NONE",
        categoryId: "category-generic",
        isActive: true,
      },
      {
        id: "prod-agreement-2",
        name: "Segundo medicamento",
        salePrice: 3000,
        prescriptionType: "NONE",
        categoryId: "category-generic",
        isActive: true,
      },
    ]);
    mockTx.healthAgreement.findUnique.mockResolvedValue({
      id: "agreement-1",
      name: "Convenio de prueba",
      isActive: true,
      validFrom: null,
      validTo: null,
      maxCoverageAmount: null,
      monthlyCoverageLimit: null,
      requiresRutValidation: false,
      productRules: [
        {
          id: "rule-generic",
          productId: null,
          categoryId: "category-generic",
          discountPercent: 20,
          maxCoverageAmount: null,
          requiresRutValidation: false,
        },
      ],
    });
    mockTx.inventoryStock.findMany.mockResolvedValue([stockFor(4, 30)]);

    await checkout("seller-1", {
      code: "VTA-CONVENIO",
      cashSessionId: "sess-open",
      taxRate: 19,
      taxDocumentType: "RECEIPT",
      agreementId: "agreement-1",
      items: [
        {
          productId: "prod-agreement",
          quantity: 1,
          discountAmount: 0,
          saleCondition: "NONE",
        },
        {
          productId: "prod-agreement-2",
          quantity: 1,
          discountAmount: 0,
          saleCondition: "NONE",
        },
      ],
      payments: [{ method: "CASH", amount: 4000 }],
    });

    expect(mockTx.sale.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          agreementDiscountAmount: 1000,
          discountAmount: 1000,
          totalAmount: 4000,
        }),
      }),
    );
    expect(mockTx.saleItem.create).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        data: expect.objectContaining({
          discountAmount: 400,
          totalAmount: 1600,
        }),
      }),
    );
    expect(mockTx.saleItem.create).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        data: expect.objectContaining({
          discountAmount: 600,
          totalAmount: 2400,
        }),
      }),
    );
  });

  it("exige RUT cuando el convenio tiene validación activada", async () => {
    mockPrisma.product.findMany.mockResolvedValue([
      {
        id: "prod-agreement",
        name: "Medicamento con convenio",
        salePrice: 2000,
        prescriptionType: "NONE",
        isActive: true,
      },
    ]);
    mockTx.healthAgreement.findUnique.mockResolvedValue({
      id: "agreement-1",
      name: "Convenio con RUT",
      isActive: true,
      validFrom: null,
      validTo: null,
      maxCoverageAmount: null,
      monthlyCoverageLimit: null,
      requiresRutValidation: true,
      productRules: [],
    });

    await expect(
      checkout("seller-1", {
        code: "VTA-CONVENIO-RUT",
        cashSessionId: "sess-open",
        taxRate: 19,
        taxDocumentType: "RECEIPT",
        agreementId: "agreement-1",
        items: [
          {
            productId: "prod-agreement",
            quantity: 1,
            discountAmount: 0,
            saleCondition: "NONE",
          },
        ],
        payments: [{ method: "CASH", amount: 1800 }],
      }),
    ).rejects.toThrowError(
      new ApiError(400, "Este convenio requiere el RUT del cliente"),
    );

    expect(mockTx.sale.create).not.toHaveBeenCalled();
  });

  it("limita el descuento de seguros al saldo mensual disponible por RUT", async () => {
    mockPrisma.product.findMany.mockResolvedValue([
      {
        id: "prod-insurance",
        name: "Medicamento genérico",
        salePrice: 1000,
        prescriptionType: "NONE",
        categoryId: "category-generic",
        isActive: true,
      },
    ]);
    mockTx.healthAgreement.findUnique.mockResolvedValue({
      id: "agreement-insurance",
      name: "Seguro complementario",
      isActive: true,
      validFrom: null,
      validTo: null,
      maxCoverageAmount: null,
      monthlyCoverageLimit: 20000,
      requiresRutValidation: true,
      productRules: [
        {
          id: "rule-generic",
          productId: null,
          categoryId: "category-generic",
          discountPercent: 15,
          maxCoverageAmount: null,
          requiresRutValidation: true,
        },
      ],
    });
    mockTx.sale.aggregate.mockResolvedValue({
      _sum: { agreementDiscountAmount: 19950 },
    });
    mockTx.inventoryStock.findMany.mockResolvedValue([stockFor(4, 30)]);

    await checkout("seller-1", {
      code: "VTA-SEGURO-TOPE",
      cashSessionId: "sess-open",
      customerRut: "11111111-1",
      taxRate: 19,
      taxDocumentType: "RECEIPT",
      agreementId: "agreement-insurance",
      items: [
        {
          productId: "prod-insurance",
          quantity: 1,
          discountAmount: 0,
          saleCondition: "NONE",
        },
      ],
      payments: [{ method: "CASH", amount: 950 }],
    });

    expect(mockTx.$queryRaw).toHaveBeenCalledOnce();
    expect(mockTx.sale.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          agreementDiscountAmount: 50,
          totalAmount: 950,
        }),
      }),
    );
  });

  it("puede vender unidades desde bodega cuando el POS no fija una ubicación", async () => {
    mockPrisma.product.findMany.mockResolvedValue([
      {
        id: "prod-warehouse",
        name: "Termómetro",
        salePrice: 5000,
        prescriptionType: "NONE",
        isActive: true,
      },
    ]);
    mockTx.inventoryStock.findMany.mockResolvedValue([
      {
        batchId: "batch-warehouse",
        locationId: "loc-warehouse",
        quantity: 4,
        reservedQuantity: 0,
        location: { isActive: true, type: "WAREHOUSE" },
        batch: {
          id: "batch-warehouse",
          expirationDate: new Date(Date.now() + 30 * 86400000),
          purchasePrice: 2500,
        },
      },
    ]);

    await checkout("seller-1", {
      code: "VTA-BODEGA",
      cashSessionId: "sess-open",
      taxRate: 19,
      taxDocumentType: "RECEIPT",
      items: [
        {
          productId: "prod-warehouse",
          quantity: 1,
          discountAmount: 0,
          saleCondition: "NONE",
          locationId: null,
        },
      ],
      payments: [{ method: "CASH", amount: 5000 }],
    });

    expect(mockTx.inventoryStock.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          batchId: "batch-warehouse",
          locationId: "loc-warehouse",
        }),
      }),
    );
    expect(mockTx.inventoryMovement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: "SALE",
          originLocationId: "loc-warehouse",
          quantity: 1,
        }),
      }),
    );
  });

  it("aborta si el stock disponible es insuficiente", async () => {
    mockPrisma.product.findMany.mockResolvedValue([
      {
        id: "prod-1",
        name: "Amoxicilina 500mg",
        salePrice: 3500,
        prescriptionType: "NONE",
        isActive: true,
      },
    ]);

    mockTx.inventoryStock.findMany.mockResolvedValue([stockFor(2, 30)]);

    await expect(
      checkout("seller-1", {
        code: "VTA-002",
        cashSessionId: "sess-open",
        taxRate: 19,
        taxDocumentType: "RECEIPT",
        items: [
          {
            productId: "prod-1",
            quantity: 4,
            discountAmount: 0,
            saleCondition: "NONE",
          },
        ],
        payments: [{ method: "CASH", amount: 14000 }],
      }),
    ).rejects.toThrowError(
      new ApiError(409, "Stock disponible insuficiente para completar la venta"),
    );

    expect(mockTx.inventoryStock.updateMany).not.toHaveBeenCalled();
    expect(mockTx.sale.update).not.toHaveBeenCalled();
  });

  it("rechaza una condición de venta distinta a la registrada en el producto", async () => {
    mockPrisma.product.findMany.mockResolvedValue([
      {
        id: "prod-simple",
        name: "Amoxicilina 500mg",
        salePrice: 3500,
        prescriptionType: "SIMPLE",
        isActive: true,
      },
    ]);

    await expect(
      checkout("seller-1", {
        code: "VTA-003",
        cashSessionId: "sess-open",
        taxRate: 19,
        taxDocumentType: "RECEIPT",
        items: [
          {
            productId: "prod-simple",
            quantity: 1,
            discountAmount: 0,
            saleCondition: "NONE",
          },
        ],
        payments: [{ method: "CASH", amount: 3500 }],
      }),
    ).rejects.toThrowError(
      new ApiError(
        400,
        'Amoxicilina 500mg es "Con receta simple" y se intentó vender como "Sin receta"',
      ),
    );

    expect(mockTx.sale.create).not.toHaveBeenCalled();
  });

  it("exige la contraseña de sesión de un ADMIN o Químico Farmacéutico y registra trazabilidad interna", async () => {
    mockPrisma.product.findMany.mockResolvedValue([
      {
        id: "prod-ctrl",
        name: "Clonazepam 2mg",
        salePrice: 4500,
        prescriptionType: "RETAINED",
        isActive: true,
      },
    ]);

    mockTx.inventoryStock.findMany.mockResolvedValue([stockFor(10, 60)]);

    await expect(
      checkout("seller-1", {
        code: "VTA-CTRL-01",
        cashSessionId: "sess-open",
        taxRate: 19,
        taxDocumentType: "RECEIPT",
        items: [
          {
            productId: "prod-ctrl",
            quantity: 1,
            discountAmount: 0,
            saleCondition: "RETAINED",
          },
        ],
        payments: [{ method: "CASH", amount: 4500 }],
      }),
    ).rejects.toThrowError(
      new ApiError(
        400,
        "Ingresa la contraseña de sesión para autorizar la venta con receta retenida",
      ),
    );

    mockPrisma.user.findUnique.mockResolvedValue({
      id: "seller-1",
      username: "admin",
      status: "ACTIVE",
      passwordHash: "hash",
      role: { code: "ADMIN", isActive: true },
    });

    await checkout("seller-1", {
      code: "VTA-CTRL-02",
      cashSessionId: "sess-open",
      taxRate: 19,
      taxDocumentType: "RECEIPT",
      validator: { password: "secreta" },
      items: [
        {
          productId: "prod-ctrl",
          quantity: 1,
          discountAmount: 0,
          saleCondition: "RETAINED",
        },
      ],
      payments: [{ method: "CASH", amount: 4500 }],
    });

    expect(mockTx.sale.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          hasRetainedItems: true,
          validatedById: "seller-1",
        }),
      }),
    );
    // La trazabilidad interna no guarda datos de pacientes.
    expect(mockTx.controlledDrugRecord.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          movementType: "DISPENSATION",
          quantity: 1,
          userId: "seller-1",
        }),
      }),
    );
  });

  it("rechaza receta retenida si la sesión actual no pertenece a un profesional autorizado", async () => {
    mockPrisma.product.findMany.mockResolvedValue([
      {
        id: "prod-ctrl",
        name: "Clonazepam 2mg",
        salePrice: 4500,
        prescriptionType: "RETAINED",
        isActive: true,
      },
    ]);
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "seller-1",
      username: "vendedor",
      status: "ACTIVE",
      passwordHash: "hash",
      role: { code: "VENDEDOR", isActive: true },
    });

    await expect(
      checkout("seller-1", {
        code: "VTA-CTRL-03",
        cashSessionId: "sess-open",
        taxRate: 19,
        taxDocumentType: "RECEIPT",
        validator: { password: "secreta" },
        items: [
          {
            productId: "prod-ctrl",
            quantity: 1,
            discountAmount: 0,
            saleCondition: "RETAINED",
          },
        ],
        payments: [{ method: "CASH", amount: 4500 }],
      }),
    ).rejects.toThrowError(
      new ApiError(
        403,
        "La sesión actual debe pertenecer a un Químico Farmacéutico o Administrador para autorizar esta venta",
      ),
    );

    expect(mockTx.sale.create).not.toHaveBeenCalled();
  });

  it("registra la devolución al anular sin modificar la dispensación original", async () => {
    mockTx.sale.findUnique.mockResolvedValue({
      id: "sale-retained",
      code: "VTA-CTRL-CANCEL",
      status: "COMPLETED",
      notes: null,
      payments: [],
      cashSession: null,
      cashSessionId: null,
      taxDocument: null,
    });
    mockTx.sale.updateMany.mockResolvedValue({ count: 1 });
    mockTx.inventoryMovement.findMany.mockResolvedValue([
      {
        productId: "prod-ctrl",
        batchId: "batch-early",
        originLocationId: "loc-pos",
        quantity: 2,
        unitCost: 900,
      },
    ]);
    mockTx.controlledDrugRecord.findFirst.mockResolvedValue({
      id: "record-dispensation",
      status: "ACTIVE",
    });
    mockTx.sale.findUniqueOrThrow.mockResolvedValue({
      id: "sale-retained",
      status: "CANCELLED",
    });

    await cancelSale("sale-retained", "admin-1", {
      reason: "Error de prueba",
    });

    expect(mockTx.controlledDrugRecord.update).not.toHaveBeenCalled();
    expect(mockTx.controlledDrugRecord.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          movementType: "RETURN",
          quantity: 2,
          userId: "admin-1",
        }),
      }),
    );
  });

  it("no repone stock vendible cuando el lote venció antes de la anulación", async () => {
    mockTx.sale.findUnique.mockResolvedValue({
      id: "sale-expired",
      code: "VTA-EXPIRED-CANCEL",
      status: "COMPLETED",
      notes: null,
      payments: [],
      cashSession: null,
      cashSessionId: null,
      taxDocument: null,
    });
    mockTx.sale.updateMany.mockResolvedValue({ count: 1 });
    mockTx.inventoryMovement.findMany.mockResolvedValue([
      {
        productId: "prod-ctrl",
        batchId: "batch-expired",
        originLocationId: "loc-pos",
        quantity: 1,
        unitCost: 900,
      },
    ]);
    mockTx.batch.findUnique.mockResolvedValue({
      isBlocked: true,
      expirationDate: new Date(Date.now() - 86400000),
    });
    mockTx.controlledDrugRecord.findFirst.mockResolvedValue({
      id: "record-dispensation",
      status: "ACTIVE",
    });
    mockTx.sale.findUniqueOrThrow.mockResolvedValue({
      id: "sale-expired",
      status: "CANCELLED",
    });

    await cancelSale("sale-expired", "admin-1", {
      reason: "Anulación con lote vencido",
    });

    expect(mockTx.inventoryStock.upsert).not.toHaveBeenCalled();
    expect(mockTx.inventoryMovement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: "EXPIRED",
          referenceType: "SALE_CANCELLATION",
          quantity: 1,
        }),
      }),
    );
  });

  it("registra la receta y la vincula al Libro ISP al vender con receta retenida", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "qf-1",
      status: "ACTIVE",
      passwordHash: "hashed",
      role: {
        code: "QUIMICO_FARMACEUTICO",
        name: "Químico Farmacéutico",
        isActive: true,
        permissions: [{ permission: { code: "controlled.authorize" } }],
      },
    });
    mockPrisma.product.findMany.mockResolvedValue([
      {
        id: "prod-ctrl",
        name: "Clonazepam 2mg",
        salePrice: 5000,
        prescriptionType: "RETAINED",
        isActive: true,
      },
    ]);
    mockTx.inventoryStock.findMany.mockResolvedValue([stockFor(10, 60)]);
    mockTx.prescription.findUnique.mockResolvedValue(null);
    mockTx.prescription.create.mockResolvedValue({ id: "rx-1" });

    await checkout("qf-1", {
      code: "VTA-RX-001",
      cashSessionId: "sess-open",
      taxRate: 19,
      taxDocumentType: "RECEIPT",
      validator: { password: "secret" },
      prescription: {
        code: null,
        format: "PHYSICAL",
        issuedAt: new Date(),
        patientRut: "11.111.111-1",
        patientName: "Juan Pérez",
        prescriberName: "Dra. María López",
        prescriberRut: "22.222.222-2",
      },
      items: [
        {
          productId: "prod-ctrl",
          quantity: 2,
          discountAmount: 0,
          saleCondition: "RETAINED",
        },
      ],
      payments: [{ method: "CASH", amount: 10000 }],
    });

    expect(mockTx.prescription.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          code: expect.stringMatching(/^FISICA-SIN-FOLIO-/),
          format: "PHYSICAL",
          condition: "RETAINED",
          status: "COMPLETED",
          patientRut: "11.111.111-1",
          patientName: "Juan Pérez",
          prescriberName: "Dra. María López",
        }),
      }),
    );
    expect(mockTx.controlledDrugRecord.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          movementType: "DISPENSATION",
          prescriptionId: "rx-1",
          quantity: 2,
        }),
      }),
    );
  });
});
