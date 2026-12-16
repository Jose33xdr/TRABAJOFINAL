import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    category: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    product: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
  },
}));

vi.mock("../../config/prisma.js", () => ({ prisma: mockPrisma }));
vi.mock("../../services/expiration.service.js", () => ({
  processExpiredBatches: vi.fn(),
}));

const { createProduct, updateProduct } = await import("./catalog.service.js");

const medicineInput = {
  name: "Medicamento de prueba",
  productType: "MEDICINE" as const,
  prescriptionType: "NONE" as const,
  controlledCategory: "NONE" as const,
  salePrice: 1990,
  minimumStock: 0,
  isActive: true,
  sku: "MED-TEST-01",
};

describe("createProduct convenio classification", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects a medicine in the general category without creating it", async () => {
    mockPrisma.category.findUnique.mockResolvedValue({
      code: "MEDICAMENTOS",
      isActive: true,
    });

    await expect(
      createProduct({ ...medicineInput, categoryId: "category-medicines" }),
    ).rejects.toThrow(
      "Clasifica el medicamento como Genéricos y bioequivalentes o Medicamentos de marca",
    );
    expect(mockPrisma.product.create).not.toHaveBeenCalled();
  });

  it("requires a category choice when creating a medicine", async () => {
    await expect(createProduct(medicineInput)).rejects.toThrow(
      "Clasifica el medicamento como Genéricos y bioequivalentes o Medicamentos de marca",
    );
    expect(mockPrisma.category.findUnique).not.toHaveBeenCalled();
  });

  it("accepts a medicine classified for agreement rules", async () => {
    mockPrisma.category.findUnique.mockResolvedValue({
      code: "CONVENIO_GENERICO",
      isActive: true,
    });
    mockPrisma.product.create.mockResolvedValue({ id: "product-1" });

    await createProduct({
      ...medicineInput,
      categoryId: "category-generic",
    });

    expect(mockPrisma.product.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          categoryId: "category-generic",
          productType: "MEDICINE",
        }),
      }),
    );
  });

  it("allows classifying an existing medicine when it is edited", async () => {
    mockPrisma.product.findUnique.mockResolvedValue({
      id: "product-1",
      categoryId: "category-medicines",
      productType: "MEDICINE",
      category: { code: "MEDICAMENTOS" },
    });
    mockPrisma.category.findUnique.mockResolvedValue({
      code: "CONVENIO_MARCA",
      isActive: true,
    });
    mockPrisma.product.update.mockResolvedValue({ id: "product-1" });

    await updateProduct("product-1", {
      productType: "MEDICINE",
      categoryId: "category-brand",
    });

    expect(mockPrisma.product.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          productType: "MEDICINE",
          categoryId: "category-brand",
        },
      }),
    );
  });

  it("does not save an existing medicine until its category is classified", async () => {
    mockPrisma.product.findUnique.mockResolvedValue({
      id: "product-1",
      categoryId: "category-medicines",
      productType: "MEDICINE",
      category: { code: "MEDICAMENTOS" },
    });
    mockPrisma.category.findUnique.mockResolvedValue({
      code: "MEDICAMENTOS",
      isActive: true,
    });

    await expect(
      updateProduct("product-1", {
        productType: "MEDICINE",
        categoryId: "category-medicines",
      }),
    ).rejects.toThrow(
      "Clasifica el medicamento como Genéricos y bioequivalentes o Medicamentos de marca",
    );
    expect(mockPrisma.product.update).not.toHaveBeenCalled();
  });
});
