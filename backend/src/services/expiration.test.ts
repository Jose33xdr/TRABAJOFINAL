import { beforeEach, describe, expect, it, vi } from "vitest";

const mockTx = {
  inventoryMovement: { create: vi.fn() },
  inventoryStock: { update: vi.fn() },
  batch: { update: vi.fn() },
  auditLog: { create: vi.fn() },
  alert: {
    findFirst: vi.fn(),
    update: vi.fn(),
    create: vi.fn(),
  },
};

const mockPrisma = {
  $transaction: vi.fn(async (callback: (tx: typeof mockTx) => unknown) =>
    callback(mockTx),
  ),
  batch: { findMany: vi.fn() },
  user: { findFirst: vi.fn() },
};

vi.mock("../config/prisma.js", () => ({ prisma: mockPrisma }));

const { processExpiredBatches } = await import("./expiration.service.js");

describe("processExpiredBatches", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("libera también reservas en lotes vencidos sin stock disponible", async () => {
    mockPrisma.user.findFirst.mockResolvedValue({ id: "admin-1" });
    mockPrisma.batch.findMany.mockResolvedValue([
      {
        id: "batch-1",
        batchNumber: "LOTE-1",
        productId: "product-1",
        expirationDate: new Date("2026-01-01T00:00:00.000Z"),
        product: { id: "product-1", name: "Medicamento", sku: "MED-1" },
        stocks: [
          {
            id: "stock-1",
            locationId: "location-1",
            quantity: 0,
            reservedQuantity: 2,
            location: { id: "location-1", name: "Bodega" },
          },
        ],
      },
    ]);
    mockTx.alert.findFirst.mockResolvedValue(null);

    await processExpiredBatches(true);

    expect(mockTx.inventoryMovement.create).not.toHaveBeenCalled();
    expect(mockTx.inventoryStock.update).toHaveBeenCalledWith({
      where: { id: "stock-1" },
      data: { quantity: 0, reservedQuantity: 0 },
    });
    expect(mockTx.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          newValues: expect.objectContaining({ removedUnits: 0 }),
        }),
      }),
    );
  });

  it("da de baja automáticamente el stock vencido en bodega y vitrina", async () => {
    mockPrisma.user.findFirst.mockResolvedValue({ id: "admin-1" });
    mockPrisma.batch.findMany.mockResolvedValue([
      {
        id: "batch-2",
        batchNumber: "LOTE-2",
        productId: "product-2",
        expirationDate: new Date("2026-01-01T00:00:00.000Z"),
        product: { id: "product-2", name: "Producto", sku: "PROD-2" },
        stocks: [
          {
            id: "stock-warehouse",
            locationId: "location-warehouse",
            quantity: 4,
            reservedQuantity: 1,
            location: { id: "location-warehouse", name: "Bodega Principal" },
          },
          {
            id: "stock-display",
            locationId: "location-display",
            quantity: 3,
            reservedQuantity: 0,
            location: { id: "location-display", name: "Vitrina" },
          },
        ],
      },
    ]);
    mockTx.alert.findFirst.mockResolvedValue(null);

    const result = await processExpiredBatches(true);

    expect(result.removedUnits).toBe(7);
    expect(mockTx.inventoryMovement.create).toHaveBeenCalledTimes(2);
    expect(mockTx.inventoryStock.update).toHaveBeenCalledTimes(2);
    expect(mockTx.batch.update).toHaveBeenCalledWith({
      where: { id: "batch-2" },
      data: { isBlocked: true, blockReason: "Medicamento vencido" },
    });
    expect(mockTx.alert.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: "EXPIRED", status: "PENDING" }),
      }),
    );
  });

  it("propaga errores para que las consultas no oculten una falla de baja", async () => {
    const failure = new Error("database unavailable");
    mockPrisma.batch.findMany.mockRejectedValue(failure);

    await expect(processExpiredBatches(true)).rejects.toBe(failure);
  });
});
