import crypto from "node:crypto";
import type { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { ApiError } from "../../utils/ApiError.js";
import { getPagination, paginationMeta } from "../../utils/pagination.js";
import { processExpiredBatches } from "../../services/expiration.service.js";
import type {
  catalogQuerySchema,
  categoryCreateSchema,
  categoryUpdateSchema,
  productCreateSchema,
  productUpdateSchema,
  productsQuerySchema,
} from "./catalog.schemas.js";

type CatalogQuery = z.infer<typeof catalogQuerySchema>;
type CategoryCreate = z.infer<typeof categoryCreateSchema>;
type CategoryUpdate = z.infer<typeof categoryUpdateSchema>;
type ProductCreate = z.infer<typeof productCreateSchema>;
type ProductUpdate = z.infer<typeof productUpdateSchema>;
type ProductsQuery = z.infer<typeof productsQuerySchema>;

// ======================================================
// CATEGORÍAS
// ======================================================

export const listCategories = async (query: CatalogQuery) => {
  const { page, limit, search, active } = query;
  const { skip, take } = getPagination(page, limit);

  const where = {
    ...(active ? { isActive: active === "true" } : {}),
    ...(search
      ? {
          OR: [
            { code: { contains: search, mode: "insensitive" as const } },
            { name: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.category.findMany({ where, skip, take, orderBy: { name: "asc" } }),
    prisma.category.count({ where }),
  ]);

  return { items, meta: paginationMeta(page, limit, total) };
};

export const getCategory = async (id: string) => {
  const item = await prisma.category.findUnique({ where: { id } });
  if (!item) throw new ApiError(404, "Categoría no encontrada");
  return item;
};

export const createCategory = (input: CategoryCreate) =>
  prisma.category.create({ data: input });

export const updateCategory = async (id: string, input: CategoryUpdate) => {
  await getCategory(id);
  return prisma.category.update({ where: { id }, data: input });
};

export const deleteCategory = async (id: string) => {
  await getCategory(id);

  const products = await prisma.product.count({ where: { categoryId: id } });
  if (products > 0) {
    throw new ApiError(
      409,
      "La categoría tiene productos asociados. Desactívala en vez de eliminarla.",
    );
  }

  await prisma.category.delete({ where: { id } });
  return { message: "Categoría eliminada correctamente" };
};

// ======================================================
// PRODUCTOS
// ======================================================

const productInclude = {
  category: true,
} as const;

const agreementMedicineCategoryCodes = new Set([
  "CONVENIO_GENERICO",
  "CONVENIO_MARCA",
]);

const validateCategory = async (categoryId: string | undefined) => {
  if (!categoryId) return;

  const category = await prisma.category.findUnique({
    where: { id: categoryId },
  });

  if (!category || !category.isActive) {
    throw new ApiError(400, "La categoría no existe o está inactiva");
  }
};

const validateMedicineAgreementCategory = async (
  productType: ProductCreate["productType"] | ProductUpdate["productType"],
  categoryId: string | undefined,
) => {
  if (productType !== "MEDICINE") return;

  const category = categoryId
    ? await prisma.category.findUnique({
        where: { id: categoryId },
        select: { code: true, isActive: true },
      })
    : null;

  if (!category || !category.isActive) {
    throw new ApiError(
      400,
      "Selecciona una categoría activa para este medicamento",
    );
  }

  if (!agreementMedicineCategoryCodes.has(category.code)) {
    throw new ApiError(
      400,
      "Clasifica el medicamento como Genéricos y bioequivalentes o Medicamentos de marca para aplicar convenios",
    );
  }
};

/**
 * Genera el identificador interno del producto. El usuario comercial no
 * necesita digitarlo: la interfaz solo pide nombre, precio y condición.
 */
export const buildDefaultSku = () =>
  `MED-${crypto.randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase()}`;

const resolveDefaultCategoryId = async (categoryId?: string) => {
  if (categoryId) {
    await validateCategory(categoryId);
    return categoryId;
  }

  let category = await prisma.category.findFirst({
    where: { code: "MEDICAMENTOS", isActive: true },
  });

  if (!category) {
    category = await prisma.category.findFirst({
      where: { isActive: true },
      orderBy: { name: "asc" },
    });
  }

  // La instalación mínima siempre funciona: si aún no existen categorías se
  // crea la categoría comercial por defecto.
  if (!category) {
    category = await prisma.category.create({
      data: {
        code: "MEDICAMENTOS",
        name: "Medicamentos",
        description: "Categoría comercial por defecto",
        isActive: true,
      },
    });
  }

  return category.id;
};

const generateUniqueSku = async () => {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const sku = buildDefaultSku();
    const existing = await prisma.product.findUnique({ where: { sku } });
    if (!existing) return sku;
  }

  return `MED-${Date.now().toString(36).toUpperCase()}`;
};

export const listProducts = async (query: ProductsQuery) => {
  // Verificación en tiempo real al consultar el catálogo desde el POS.
  await processExpiredBatches();

  const { page, limit, search } = query;
  const { skip, take } = getPagination(page, limit);

  const where = {
    ...(query.active ? { isActive: query.active === "true" } : {}),
    ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    ...(query.productType ? { productType: query.productType } : {}),
    ...(query.prescriptionType
      ? { prescriptionType: query.prescriptionType }
      : {}),
    ...(query.controlledCategory
      ? { controlledCategory: query.controlledCategory }
      : {}),
    ...(search
      ? {
          OR: [
            { sku: { contains: search, mode: "insensitive" as const } },
            { barcode: { contains: search, mode: "insensitive" as const } },
            { name: { contains: search, mode: "insensitive" as const } },
            {
              concentration: { contains: search, mode: "insensitive" as const },
            },
          ],
        }
      : {}),
  };

  const [items, total] = await prisma.$transaction([
    prisma.product.findMany({
      where,
      include: {
        ...productInclude,
        _count: {
          select: {
            batches: true,
            purchaseOrderDetails: true,
            saleItems: true,
            inventoryMovements: true,
            controlledRecords: true,
            prescriptionItems: true,
          },
        },
      },
      skip,
      take,
      orderBy: { name: "asc" },
    }),
    prisma.product.count({ where }),
  ]);

  return { items, meta: paginationMeta(page, limit, total) };
};

export const getProduct = async (id: string) => {
  const product = await prisma.product.findUnique({
    where: { id },
    include: productInclude,
  });
  if (!product) throw new ApiError(404, "Producto no encontrado");
  return product;
};

export const createProduct = async (input: ProductCreate) => {
  const productType = input.productType ?? "MEDICINE";
  if (productType === "MEDICINE" && !input.categoryId) {
    throw new ApiError(
      400,
      "Clasifica el medicamento como Genéricos y bioequivalentes o Medicamentos de marca para aplicar convenios",
    );
  }

  const categoryId = await resolveDefaultCategoryId(input.categoryId);
  await validateMedicineAgreementCategory(productType, categoryId);
  const sku = input.sku?.trim() || (await generateUniqueSku());

  return prisma.product.create({
    data: {
      ...input,
      sku,
      categoryId,
      productType,
      purchasePrice: input.purchasePrice ?? null,
    },
    include: productInclude,
  });
};

export const updateProduct = async (id: string, input: ProductUpdate) => {
  const existing = await getProduct(id);
  await validateCategory(input.categoryId);

  const productType = input.productType ?? existing.productType;
  const categoryId = input.categoryId ?? existing.categoryId;
  if (input.categoryId !== undefined || input.productType === "MEDICINE") {
    await validateMedicineAgreementCategory(productType, categoryId);
  }

  return prisma.product.update({
    where: { id },
    data: input,
    include: productInclude,
  });
};

export const deleteProduct = async (id: string) => {
  return prisma.$transaction(async (tx) => {
    const product = await tx.product.findUnique({
      where: { id },
      select: {
        id: true,
        sku: true,
        name: true,
      },
    });
    if (!product) throw new ApiError(404, "Producto no encontrado");

    const targetBatches = await tx.batch.findMany({
      where: { productId: id },
      select: { id: true },
    });
    const batchIds = targetBatches.map((batch) => batch.id);
    const [purchaseOrderDetails, controlledRecords, prescriptionItems, saleItems] =
      await Promise.all([
        tx.purchaseOrderDetail.count({ where: { productId: id } }),
        tx.controlledDrugRecord.count({ where: { productId: id } }),
        tx.prescriptionItem.count({ where: { productId: id } }),
        tx.saleItem.findMany({
          where: { productId: id },
          select: {
            id: true,
            saleId: true,
            sale: {
              select: {
                id: true,
                code: true,
                status: true,
                cashSessionId: true,
                items: { select: { id: true, productId: true } },
                taxDocument: {
                  select: {
                    status: true,
                    siiTrackId: true,
                    folio: true,
                    xmlUrl: true,
                    pdfUrl: true,
                  },
                },
              },
            },
          },
        }),
      ]);

    if (controlledRecords > 0 || prescriptionItems > 0) {
      throw new ApiError(
        409,
        "No se puede eliminar este producto porque tiene registros de control o receta que deben conservarse.",
      );
    }

    const affectedSales = new Map<
      string,
      NonNullable<(typeof saleItems)[number]["sale"]>
    >();
    for (const item of saleItems) {
      if (!item.sale) {
        throw new ApiError(
          409,
          "No se puede eliminar el producto porque existe una línea de venta sin venta asociada.",
        );
      }
      affectedSales.set(item.sale.id, item.sale);
    }
    for (const sale of affectedSales.values()) {
      if (sale.items.length !== 1 || sale.items[0]?.productId !== id) {
        throw new ApiError(
          409,
          `No se puede eliminar "${product.name}": la venta ${sale.code} también contiene otros productos. Anula o corrige esa venta primero.`,
        );
      }

      const taxDocument = sale.taxDocument;
      if (
        taxDocument &&
        (taxDocument.status !== "PENDING" ||
          taxDocument.siiTrackId !== null ||
          taxDocument.folio !== null ||
          taxDocument.xmlUrl !== null ||
          taxDocument.pdfUrl !== null)
      ) {
        throw new ApiError(
          409,
          `No se puede eliminar "${product.name}": la venta ${sale.code} tiene un documento tributario emitido o externo.`,
        );
      }
    }

    const saleIds = [...affectedSales.keys()];
    const cashMovements = await tx.cashMovement.findMany({
      where: { saleId: { in: saleIds } },
      select: {
        id: true,
        saleId: true,
        cashSessionId: true,
        type: true,
        amount: true,
      },
    });
    const affectedSessionIds = [
      ...new Set(cashMovements.map((movement) => movement.cashSessionId)),
    ];

    if (saleIds.length > 0) {
      await tx.taxDocument.deleteMany({
        where: { saleId: { in: saleIds } },
      });
      await tx.cashMovement.deleteMany({
        where: { saleId: { in: saleIds } },
      });
      await tx.sale.deleteMany({ where: { id: { in: saleIds } } });
    }

    if (batchIds.length > 0) {
      await tx.inventoryMovement.deleteMany({
        where: { batchId: { in: batchIds } },
      });
      await tx.inventoryStock.deleteMany({
        where: { batchId: { in: batchIds } },
      });
      await tx.batch.deleteMany({ where: { id: { in: batchIds } } });
    }

    if (purchaseOrderDetails > 0) {
      await tx.purchaseOrderDetail.deleteMany({ where: { productId: id } });
    }

    await tx.product.delete({ where: { id } });

    for (const cashSessionId of affectedSessionIds) {
      const session = await tx.cashSession.findUnique({
        where: { id: cashSessionId },
        select: {
          status: true,
          openingAmount: true,
          expectedAmount: true,
          countedAmount: true,
          movements: { select: { type: true, amount: true } },
        },
      });
      if (!session || session.status !== "CLOSED" || session.countedAmount === null) {
        continue;
      }

      const openingMovement = session.movements.find(
        (movement) => movement.type === "OPENING",
      );
      const base = openingMovement ? 0 : Number(session.openingAmount);
      const expectedAmount = Math.round(
        base +
          session.movements.reduce((sum, movement) => {
            const amount = Number(movement.amount);
            if (
              movement.type === "OPENING" ||
              movement.type === "SALE" ||
              movement.type === "INCOME"
            ) {
              return sum + amount;
            }
            if (
              movement.type === "EXPENSE" ||
              movement.type === "REFUND" ||
              movement.type === "WITHDRAWAL"
            ) {
              return sum - amount;
            }
            return sum;
          }, 0),
      );
      const countedAmount = Number(session.countedAmount);

      await tx.cashSession.update({
        where: { id: cashSessionId },
        data: {
          expectedAmount,
          differenceAmount: Math.round(countedAmount - expectedAmount),
        },
      });
    }

    return { message: "Producto eliminado correctamente" };
  });
};
