import crypto from "node:crypto";
import type { z } from "zod";
import type { Prisma, PrescriptionType } from "../../../generated/prisma/client.js";
import { prisma } from "../../config/prisma.js";
import { ApiError } from "../../utils/ApiError.js";
import { getPagination, paginationMeta } from "../../utils/pagination.js";
import { verifyPassword } from "../../utils/password.js";
import { processExpiredBatches } from "../../services/expiration.service.js";
import {
  calculateAgreementLineDiscounts,
  getMonthlyAgreementDiscountUsed,
} from "../agreements/agreements.service.js";
import type {
  cancelSaleSchema,
  checkoutSchema,
  salesQuerySchema,
} from "./sales.schemas.js";

type CheckoutInput = z.infer<typeof checkoutSchema>;
type SalesQuery = z.infer<typeof salesQuerySchema>;
type CancelSaleInput = z.infer<typeof cancelSaleSchema>;

const roundMoney = (value: number) => Math.round(value);
const asNumber = (value: unknown) => Number(value ?? 0);

const VALIDATOR_ROLES = ["QUIMICO_FARMACEUTICO", "ADMIN"];

const conditionLabel = (condition: PrescriptionType) => {
  switch (condition) {
    case "RETAINED":
      return "Con receta retenida";
    case "SIMPLE":
      return "Con receta simple";
    default:
      return "Sin receta";
  }
};

const saleInclude = {
  seller: {
    select: { id: true, firstName: true, lastName: true, username: true },
  },
  validatedBy: {
    select: { id: true, firstName: true, lastName: true, username: true },
  },
  cashSession: {
    include: { cashRegister: true },
  },
  items: {
    include: {
      product: true,
      batchAllocations: {
        include: { batch: true },
      },
    },
  },
  payments: true,
  taxDocument: true,
  agreement: true,
} as const;

type FefoAllocation = {
  batchId: string;
  locationId: string;
  quantity: number;
  reservedQuantity: number;
  unitCost: number | null;
};

const allocateFefo = async (
  tx: Prisma.TransactionClient,
  productId: string,
  quantity: number,
  locationId?: string | null,
): Promise<FefoAllocation[]> => {
  const now = new Date();

  const stocks = await tx.inventoryStock.findMany({
    where: {
      ...(locationId ? { locationId } : {}),
      quantity: { gt: 0 },
      location: { isActive: true, type: { not: "QUARANTINE" } },
      batch: {
        productId,
        isBlocked: false,
        // FEFO: solo lotes vigentes, del vencimiento más próximo al más lejano.
        expirationDate: { gt: now },
      },
    },
    include: {
      batch: true,
    },
    orderBy: {
      batch: {
        expirationDate: "asc",
      },
    },
  });

  let remaining = quantity;
  const allocations: FefoAllocation[] = [];

  for (const stock of stocks) {
    if (remaining <= 0) break;

    const reservedQty = Number(stock.reservedQuantity);
    const available = Math.max(0, Number(stock.quantity) - reservedQty);

    if (available <= 0) continue;

    const allocated = Math.min(available, remaining);

    allocations.push({
      batchId: stock.batchId,
      locationId: stock.locationId,
      quantity: allocated,
      reservedQuantity: reservedQty,
      unitCost:
        stock.batch.purchasePrice === null
          ? null
          : Number(stock.batch.purchasePrice),
    });

    remaining -= allocated;
  }

  if (remaining > 0) {
    throw new ApiError(409, "Stock disponible insuficiente para completar la venta");
  }

  return allocations;
};

// ======================================================
// AUTORIZACIÓN TÉCNICA (RECETA RETENIDA)
// ======================================================

const authorizeValidator = async (sellerId: string, input: CheckoutInput) => {
  if (!input.validator?.password) {
    throw new ApiError(
      400,
      "Ingresa la contraseña de sesión para autorizar la venta con receta retenida",
    );
  }

  const validator = await prisma.user.findUnique({
    where: { id: sellerId },
    include: { role: true },
  });

  if (!validator || validator.status !== "ACTIVE" || !validator.role.isActive) {
    throw new ApiError(403, "Usuario validador inexistente o inactivo");
  }

  if (!VALIDATOR_ROLES.includes(validator.role.code)) {
    throw new ApiError(
      403,
      "La sesión actual debe pertenecer a un Químico Farmacéutico o Administrador para autorizar esta venta",
    );
  }

  const validPassword = await verifyPassword(
    input.validator.password,
    validator.passwordHash,
  );

  if (!validPassword) {
    throw new ApiError(401, "La contraseña de sesión es incorrecta");
  }

  return validator;
};

// ======================================================
// CONSULTAS
// ======================================================

export const listSales = async (query: SalesQuery) => {
  const {
    page,
    limit,
    search,
    status,
    sellerId,
    cashSessionId,
    condition,
    documentType,
    from,
    to,
  } = query;
  const { skip, take } = getPagination(page, limit);

  const where = {
    ...(status ? { status } : {}),
    ...(sellerId ? { sellerId } : {}),
    ...(cashSessionId ? { cashSessionId } : {}),
    ...(condition ? { items: { some: { saleCondition: condition } } } : {}),
    ...(documentType ? { taxDocument: { type: documentType } } : {}),
    ...(from || to
      ? {
          saleDate: {
            ...(from ? { gte: from } : {}),
            ...(to ? { lte: to } : {}),
          },
        }
      : {}),
    ...(search
      ? {
          OR: [
            { code: { contains: search, mode: "insensitive" as const } },
            { customerRut: { contains: search, mode: "insensitive" as const } },
            { customerName: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [items, total] = await prisma.$transaction([
    prisma.sale.findMany({
      where,
      include: saleInclude,
      skip,
      take,
      orderBy: { saleDate: "desc" },
    }),
    prisma.sale.count({ where }),
  ]);

  return { items, meta: paginationMeta(page, limit, total) };
};

export const getSale = async (id: string) => {
  const sale = await prisma.sale.findUnique({
    where: { id },
    include: saleInclude,
  });

  if (!sale) throw new ApiError(404, "Venta no encontrada");
  return sale;
};

// ======================================================
// CHECKOUT
// ======================================================

export const checkout = async (sellerId: string, input: CheckoutInput) => {
  // Ningún lote vencido debe poder venderse: se procesa antes de validar stock.
  await processExpiredBatches();

  if (
    input.taxDocumentType === "INVOICE" &&
    (!input.customerRut ||
      !input.customerBusinessName ||
      !input.customerBusinessActivity ||
      !input.customerAddress)
  ) {
    throw new ApiError(
      400,
      "Para factura se requieren RUT, razón social, giro y dirección",
    );
  }

  const productIds = [...new Set(input.items.map((item) => item.productId))];
  const products = await prisma.product.findMany({
    where: { id: { in: productIds }, isActive: true },
  });

  if (products.length !== productIds.length) {
    throw new ApiError(400, "Uno o más productos no existen o están inactivos");
  }

  const productMap = new Map(products.map((product) => [product.id, product]));

  // Validar que la condición declarada en el POS coincida con la del producto.
  for (const item of input.items) {
    const product = productMap.get(item.productId)!;

    if (product.prescriptionType !== item.saleCondition) {
      throw new ApiError(
        400,
        `${product.name} es "${conditionLabel(product.prescriptionType)}" y se intentó vender como "${conditionLabel(item.saleCondition)}"`,
      );
    }
  }

  const hasRetainedItems = input.items.some(
    (item) => item.saleCondition === "RETAINED",
  );

  const validator = hasRetainedItems
    ? await authorizeValidator(sellerId, input)
    : null;

  return prisma.$transaction(async (tx) => {
    const session = await tx.cashSession.findUnique({
      where: { id: input.cashSessionId },
    });

    if (!session || session.status !== "OPEN") {
      throw new ApiError(409, "Debe existir una sesión de caja abierta");
    }

    const agreement = input.agreementId
      ? await tx.healthAgreement.findUnique({
          where: { id: input.agreementId },
          include: { productRules: true },
        })
      : null;
    if (input.agreementId && !agreement) {
      throw new ApiError(404, "Convenio de salud no encontrado");
    }
    if (agreement?.requiresRutValidation && !input.customerRut) {
      throw new ApiError(400, "Este convenio requiere el RUT del cliente");
    }

    type PreparedSaleItem = {
      productId: string;
      quantity: number;
      discountAmount: number;
      saleCondition: PrescriptionType;
      locationId?: string | null;
      product: {
        id: string;
        name: string;
        salePrice: unknown;
        prescriptionType: PrescriptionType;
        categoryId: string;
      };
      unitPrice: number;
      lineGross: number;
      lineNet: number;
      lineTax: number;
      lineTotal: number;
    };

    const preparedItems: PreparedSaleItem[] = [];

    let subtotal = 0;
    let discountAmount = 0;
    let totalAmount = 0;
    let exactNetSum = 0;
    let exactTaxSum = 0;
    const divisor = 1 + input.taxRate / 100;

    for (const item of input.items) {
      const product = productMap.get(item.productId)!;

      const unitPrice = asNumber(product.salePrice);
      const lineGross = roundMoney(unitPrice * item.quantity);
      const itemDiscountAmount = item.discountAmount;

      if (itemDiscountAmount > lineGross) {
        throw new ApiError(
          400,
          `El descuento de ${product.name} supera el total de la línea`,
        );
      }

      const lineTotal = roundMoney(lineGross - itemDiscountAmount);
      const exactLineNet = lineTotal / divisor;
      const exactLineTax = lineTotal - exactLineNet;
      const lineNet = roundMoney(exactLineNet);
      const lineTax = roundMoney(lineTotal - lineNet);

      subtotal += lineGross;
      discountAmount += itemDiscountAmount;
      totalAmount += lineTotal;
      exactNetSum += exactLineNet;
      exactTaxSum += exactLineTax;

      preparedItems.push({
        productId: item.productId,
        quantity: item.quantity,
        discountAmount: itemDiscountAmount,
        saleCondition: item.saleCondition,
        locationId: item.locationId,
        product,
        unitPrice,
        lineGross,
        lineNet,
        lineTax,
        lineTotal,
      });
    }

    subtotal = roundMoney(subtotal);
    discountAmount = roundMoney(discountAmount);
    totalAmount = roundMoney(totalAmount);

    let agreementDiscountAmount = 0;
    if (agreement) {
      const agreementLines = preparedItems.map((item) => ({
        productId: item.productId,
        categoryId: item.product.categoryId,
        lineTotal: item.lineTotal,
      }));
      const baseCoverage = calculateAgreementLineDiscounts(
        agreement,
        agreementLines,
      );
      if (baseCoverage.requiresRutValidation && !input.customerRut) {
        throw new ApiError(400, "Este convenio requiere el RUT del cliente");
      }

      let monthlyRemaining: number | null = null;
      if (
        agreement.monthlyCoverageLimit !== null &&
        agreement.monthlyCoverageLimit !== undefined
      ) {
        if (!input.customerRut) {
          throw new ApiError(
            400,
            "Ingresa el RUT para consultar el tope mensual del convenio",
          );
        }
        const lockKey = `agreement-monthly:${agreement.id}:${input.customerRut}`;
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
        const monthlyUsed = await getMonthlyAgreementDiscountUsed(
          tx,
          agreement.id,
          input.customerRut,
        );
        monthlyRemaining = Math.max(
          0,
          roundMoney(Number(agreement.monthlyCoverageLimit) - monthlyUsed),
        );
      }

      const coverage = calculateAgreementLineDiscounts(
        agreement,
        agreementLines,
        monthlyRemaining,
      );
      agreementDiscountAmount = coverage.totalDiscount;
      discountAmount = roundMoney(discountAmount + coverage.totalDiscount);
      if (agreementDiscountAmount > 0) {
        preparedItems.forEach((item, index) => {
          const allocatedDiscount = coverage.lineDiscounts[index] ?? 0;
          item.discountAmount = roundMoney(
            item.discountAmount + allocatedDiscount,
          );
          item.lineTotal = roundMoney(item.lineTotal - allocatedDiscount);
          item.lineNet = roundMoney(item.lineTotal / divisor);
          item.lineTax = roundMoney(item.lineTotal - item.lineNet);
        });
      }
      totalAmount = roundMoney(Math.max(0, totalAmount - agreementDiscountAmount));
    }

    const netAmount =
      agreementDiscountAmount > 0
        ? roundMoney(
            preparedItems.reduce((sum, item) => sum + item.lineNet, 0),
          )
        : roundMoney(exactNetSum);
    const taxAmount =
      agreementDiscountAmount > 0
        ? roundMoney(totalAmount - netAmount)
        : netAmount + roundMoney(exactTaxSum) === totalAmount
          ? roundMoney(exactTaxSum)
          : roundMoney(totalAmount - netAmount);

    const paymentsTotal = roundMoney(
      input.payments.reduce((sum, payment) => sum + payment.amount, 0),
    );

    if (paymentsTotal !== totalAmount) {
      throw new ApiError(
        agreement?.monthlyCoverageLimit !== null &&
          agreement?.monthlyCoverageLimit !== undefined
          ? 409
          : 400,
        `Los pagos (${paymentsTotal}) deben coincidir con el total de la venta (${totalAmount})${agreement?.monthlyCoverageLimit !== null && agreement?.monthlyCoverageLimit !== undefined ? ". El saldo del tope mensual pudo cambiar; actualiza la cotización antes de cobrar" : ""}`,
      );
    }

    let prescriptionId: string | null = null;
    if (hasRetainedItems && input.prescription) {
      if (
        input.prescription.documentKey &&
        !input.prescription.documentKey.startsWith(
          `prescriptions/${sellerId}/`,
        )
      ) {
        throw new ApiError(403, "El archivo de receta no pertenece al usuario autenticado");
      }

      if (input.prescription.code) {
        const existingPrescription = await tx.prescription.findUnique({
          where: { code: input.prescription.code },
          select: { id: true },
        });
        if (existingPrescription) {
          throw new ApiError(
            409,
            `Ya existe una receta registrada con el folio "${input.prescription.code}".`,
          );
        }
      }

      const issuedAt = input.prescription.issuedAt;
      const expiresAt = new Date(issuedAt);
      expiresAt.setUTCDate(expiresAt.getUTCDate() + 30);
      const prescriptionCode =
        input.prescription.code ??
        `FISICA-SIN-FOLIO-${crypto.randomUUID()}`;

      const retainedByProduct = new Map<string, number>();
      for (const item of preparedItems) {
        if (item.saleCondition === "RETAINED") {
          retainedByProduct.set(
            item.productId,
            (retainedByProduct.get(item.productId) ?? 0) + item.quantity,
          );
        }
      }

      const createdPrescription = await tx.prescription.create({
        data: {
          code: prescriptionCode,
          format: input.prescription.format,
          condition: "RETAINED",
          status: "COMPLETED",
          patientRut: input.prescription.patientRut,
          patientName: input.prescription.patientName,
          prescriberName: input.prescription.prescriberName,
          prescriberRut: input.prescription.prescriberRut ?? null,
          issuedAt,
          expiresAt,
          notes: input.prescription.notes ?? null,
          documentUrl: input.prescription.documentKey ?? null,
          items: {
            create: Array.from(retainedByProduct.entries()).map(
              ([productId, quantity]) => ({
                productId,
                prescribedQuantity: quantity,
                dispensedQuantity: quantity,
              }),
            ),
          },
        },
      });
      prescriptionId = createdPrescription.id;
    }

    const sale = await tx.sale.create({
      data: {
        code: input.code,
        status: "DRAFT",
        sellerId,
        cashSessionId: input.cashSessionId,
        customerRut: input.customerRut ?? null,
        customerName: input.customerName ?? null,
        customerBusinessName: input.customerBusinessName ?? null,
        customerBusinessActivity: input.customerBusinessActivity ?? null,
        customerAddress: input.customerAddress ?? null,
        hasRetainedItems,
        validatedById: validator?.id ?? null,
        prescriptionId,
        agreementId: input.agreementId ?? null,
        agreementDiscountAmount,
        subtotal,
        discountAmount,
        netAmount,
        taxAmount,
        totalAmount,
        notes: input.notes ?? null,
      },
    });

    for (const item of preparedItems) {
      const allocations = await allocateFefo(
        tx,
        item.productId,
        item.quantity,
        item.locationId,
      );

      const saleItem = await tx.saleItem.create({
        data: {
          saleId: sale.id,
          productId: item.productId,
          quantity: item.quantity,
          saleCondition: item.saleCondition,
          unitPrice: item.unitPrice,
          discountAmount: item.discountAmount,
          netAmount: item.lineNet,
          taxAmount: item.lineTax,
          totalAmount: item.lineTotal,
        },
      });

      const batchTotals = new Map<string, number>();

      for (const allocation of allocations) {
        const updatedStock = await tx.inventoryStock.updateMany({
          where: {
            batchId: allocation.batchId,
            locationId: allocation.locationId,
            quantity: {
              gte: allocation.quantity + allocation.reservedQuantity,
            },
          },
          data: {
            quantity: { decrement: allocation.quantity },
          },
        });

        if (updatedStock.count === 0) {
          throw new ApiError(
            409,
            "Conflicto de concurrencia: el stock del lote fue consumido por otra transacción simultánea.",
          );
        }

        const postStock = await tx.inventoryStock.findUnique({
          where: {
            batchId_locationId: {
              batchId: allocation.batchId,
              locationId: allocation.locationId,
            },
          },
        });

        if (!postStock || postStock.quantity - postStock.reservedQuantity < 0) {
          throw new ApiError(
            409,
            "Stock disponible insuficiente considerando unidades reservadas.",
          );
        }

        await tx.inventoryMovement.create({
          data: {
            type: "SALE",
            productId: item.productId,
            batchId: allocation.batchId,
            originLocationId: allocation.locationId,
            quantity: allocation.quantity,
            unitCost: allocation.unitCost,
            referenceType: "SALE",
            referenceId: sale.id,
            reason: `Venta ${input.code}`,
            userId: sellerId,
          },
        });

        // Libro interno ampliado de controlados (Libro ISP).
        // No constituye integración oficial con plataforma del ISP.
        if (item.saleCondition === "RETAINED" && validator) {
          await tx.controlledDrugRecord.create({
            data: {
              recordNumber: `CTRL-${crypto.randomUUID()}`,
              movementType: "DISPENSATION",
              productId: item.productId,
              batchId: allocation.batchId,
              saleId: sale.id,
              prescriptionId,
              quantity: allocation.quantity,
              reason: `Dispensación venta ${input.code}`,
              userId: validator.id,
            },
          });
        }

        batchTotals.set(
          allocation.batchId,
          (batchTotals.get(allocation.batchId) ?? 0) + allocation.quantity,
        );
      }

      for (const [batchId, quantity] of batchTotals.entries()) {
        await tx.saleItemBatch.create({
          data: {
            saleItemId: saleItem.id,
            batchId,
            quantity,
          },
        });
      }
    }

    for (const payment of input.payments) {
      await tx.payment.create({
        data: {
          saleId: sale.id,
          method: payment.method,
          amount: payment.amount,
          referenceCode: payment.referenceCode ?? null,
        },
      });
    }

    const cashPaid = roundMoney(
      input.payments
        .filter((payment) => payment.method === "CASH")
        .reduce((sum, payment) => sum + payment.amount, 0),
    );

    if (cashPaid > 0) {
      await tx.cashMovement.create({
        data: {
          cashSessionId: input.cashSessionId,
          type: "SALE",
          amount: cashPaid,
          description: `Venta ${input.code}`,
          saleId: sale.id,
          userId: sellerId,
        },
      });
    }

    await tx.taxDocument.create({
      data: {
        saleId: sale.id,
        type: input.taxDocumentType,
        status: "PENDING",
      },
    });

    await tx.sale.update({
      where: { id: sale.id },
      data: { status: "COMPLETED" },
    });

    return tx.sale.findUnique({
      where: { id: sale.id },
      include: saleInclude,
    });
  });
};

// ======================================================
// ANULACIÓN (REVERSA DE STOCK Y REGISTRO INTERNO)
// ======================================================

export const cancelSale = async (
  saleId: string,
  userId: string,
  input: CancelSaleInput,
) => {
  return prisma.$transaction(async (tx) => {
    const sale = await tx.sale.findUnique({
      where: { id: saleId },
      include: saleInclude,
    });

    if (!sale) throw new ApiError(404, "Venta no encontrada");

    const updatedSale = await tx.sale.updateMany({
      where: { id: saleId, status: "COMPLETED" },
      data: {
        status: "CANCELLED",
        notes: sale.notes
          ? `${sale.notes}\nANULACIÓN: ${input.reason}`
          : `ANULACIÓN: ${input.reason}`,
      },
    });

    if (updatedSale.count === 0) {
      throw new ApiError(409, "Solo se pueden anular ventas completadas");
    }

    const cashPaid = roundMoney(
      sale.payments
        .filter((payment) => payment.method === "CASH")
        .reduce((sum, payment) => sum + asNumber(payment.amount), 0),
    );

    if (cashPaid > 0) {
      if (
        !sale.cashSession ||
        sale.cashSession.status === "CLOSED" ||
        sale.cashSession.status !== "OPEN"
      ) {
        throw new ApiError(
          409,
          "No se puede anular una venta con pago en efectivo porque la sesión de caja asociada está cerrada",
        );
      }
    }

    const saleMovements = await tx.inventoryMovement.findMany({
      where: {
        type: "SALE",
        referenceType: "SALE",
        referenceId: saleId,
      },
    });

    for (const movement of saleMovements) {
      if (!movement.originLocationId) continue;

      // Si el lote venció (o fue bloqueado) después de la venta, las unidades
      // devueltas no pueden reingresar al stock vendible. Se registra la baja
      // para conservar la trazabilidad y se mantiene la invariante de que un
      // lote vencido queda bloqueado y con cantidades en cero.
      const batch = await tx.batch.findUnique({
        where: { id: movement.batchId },
        select: { isBlocked: true, expirationDate: true },
      });
      const canRestock =
        batch !== null && !batch.isBlocked && batch.expirationDate > new Date();

      if (canRestock) {
        await tx.inventoryStock.upsert({
          where: {
            batchId_locationId: {
              batchId: movement.batchId,
              locationId: movement.originLocationId,
            },
          },
          update: {
            quantity: { increment: movement.quantity },
          },
          create: {
            batchId: movement.batchId,
            locationId: movement.originLocationId,
            quantity: movement.quantity,
            reservedQuantity: 0,
          },
        });

        await tx.inventoryMovement.create({
          data: {
            type: "CUSTOMER_RETURN",
            productId: movement.productId,
            batchId: movement.batchId,
            destinationLocationId: movement.originLocationId,
            quantity: movement.quantity,
            unitCost: movement.unitCost,
            referenceType: "SALE_CANCELLATION",
            referenceId: saleId,
            reason: input.reason,
            userId,
          },
        });
      } else {
        await tx.inventoryMovement.create({
          data: {
            type: "EXPIRED",
            productId: movement.productId,
            batchId: movement.batchId,
            quantity: movement.quantity,
            unitCost: movement.unitCost,
            referenceType: "SALE_CANCELLATION",
            referenceId: saleId,
            reason: `Anulación venta ${sale.code}: lote vencido o bloqueado, las unidades no reingresan a stock`,
            userId,
          },
        });
      }

      const originalCtrl = await tx.controlledDrugRecord.findFirst({
        where: {
          saleId,
          productId: movement.productId,
          batchId: movement.batchId,
          movementType: "DISPENSATION",
        },
      });

      if (originalCtrl && originalCtrl.status !== "CANCELLED") {
        await tx.controlledDrugRecord.create({
          data: {
            recordNumber: `CTRL-${crypto.randomUUID()}`,
            movementType: "RETURN",
            status: "ACTIVE",
            productId: movement.productId,
            batchId: movement.batchId,
            saleId,
            prescriptionId: originalCtrl.prescriptionId ?? null,
            quantity: movement.quantity,
            reason: `Anulación venta ${sale.code}: ${input.reason}`,
            userId,
          },
        });
      }
    }

    if (cashPaid > 0 && sale.cashSessionId) {
      await tx.cashMovement.create({
        data: {
          cashSessionId: sale.cashSessionId,
          type: "REFUND",
          amount: cashPaid,
          description: `Anulación venta ${sale.code}: ${input.reason}`,
          saleId,
          userId,
        },
      });
    }

    if (sale.taxDocument) {
      await tx.taxDocument.update({
        where: { saleId },
        data: {
          status: "CANCELLED",
          siiResponse: `Documento anulado localmente: ${input.reason}`,
        },
      });
    }

    return tx.sale.findUniqueOrThrow({
      where: { id: saleId },
      include: saleInclude,
    });
  });
};
