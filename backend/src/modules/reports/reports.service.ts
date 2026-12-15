import { prisma } from "../../config/prisma.js";
import { getPagination, paginationMeta } from "../../utils/pagination.js";
import { computeControlledLedger } from "../controlled/controlled.ledger.js";
import type {
  AuditQuery,
  DateRangeQuery,
  SalesReportQuery,
} from "./reports.schemas.js";
import {
  getConditionLabel,
  getDocumentTypeLabel,
  resolveDateRange,
} from "./reports.schemas.js";

const dateFilter = (from: Date | null, to: Date | null) =>
  from || to
    ? {
        ...(from ? { gte: from } : {}),
        ...(to ? { lte: to } : {}),
      }
    : undefined;

// ======================================================
// DASHBOARD
// ======================================================

export const dashboard = async () => {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const thirtyDays = new Date(now.getTime() + 30 * 86400000);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 86400000);

  const [
    todaySales,
    todayRevenue,
    activeProducts,
    lowStockProducts,
    expiringBatches,
    expiredBatches,
    openCashSessions,
    pendingAlerts,
    retainedSalesToday,
    recentSaleItems,
  ] = await Promise.all([
    prisma.sale.count({
      where: { status: "COMPLETED", saleDate: { gte: today } },
    }),
    prisma.sale.aggregate({
      where: { status: "COMPLETED", saleDate: { gte: today } },
      _sum: { totalAmount: true },
    }),
    prisma.product.count({ where: { isActive: true } }),
    prisma.product.findMany({
      where: { isActive: true },
      select: {
        id: true,
        sku: true,
        name: true,
        productType: true,
        minimumStock: true,
        prescriptionType: true,
        batches: {
          where: {
            isBlocked: false,
            expirationDate: { gt: now },
          },
          select: {
            stocks: {
              where: {
                location: {
                  isActive: true,
                  type: { not: "QUARANTINE" },
                },
              },
              select: { quantity: true, reservedQuantity: true },
            },
          },
        },
      },
    }),
    prisma.batch.count({
      where: {
        isBlocked: false,
        expirationDate: { gt: now, lte: thirtyDays },
        stocks: {
          some: {
            quantity: { gt: 0 },
            location: {
              isActive: true,
              type: { not: "QUARANTINE" },
            },
          },
        },
      },
    }),
    prisma.batch.count({
      where: {
        OR: [
          { expirationDate: { lte: now } },
          { blockReason: { equals: "Medicamento vencido" } },
        ],
      },
    }),
    prisma.cashSession.count({ where: { status: "OPEN" } }),
    prisma.alert.count({ where: { status: "PENDING" } }),
    prisma.sale.count({
      where: {
        status: "COMPLETED",
        hasRetainedItems: true,
        saleDate: { gte: today },
      },
    }),
    prisma.saleItem.findMany({
      where: {
        sale: {
          status: "COMPLETED",
          saleDate: { gte: thirtyDaysAgo },
        },
      },
      select: {
        quantity: true,
        totalAmount: true,
        product: {
          select: {
            id: true,
            sku: true,
            name: true,
            category: { select: { id: true, name: true } },
          },
        },
      },
    }),
  ]);

  const lowStock = lowStockProducts
    .map((product) => ({
      id: product.id,
      sku: product.sku,
      name: product.name,
      productType: product.productType,
      prescriptionType: product.prescriptionType,
      minimumStock: product.minimumStock,
      stock: product.batches.reduce(
        (sum, batch) =>
          sum +
          batch.stocks.reduce(
            (inner, stock) =>
              inner + Math.max(0, stock.quantity - stock.reservedQuantity),
            0,
          ),
        0,
      ),
    }))
    .filter((product) => product.stock <= product.minimumStock);

  const categoryMap = new Map<
    string,
    { categoryId: string; categoryName: string; units: number; revenue: number }
  >();
  const productMap = new Map<
    string,
    { productId: string; sku: string; name: string; categoryName: string; units: number; revenue: number }
  >();

  for (const item of recentSaleItems) {
    const catId = item.product.category.id;
    const catName = item.product.category.name;
    const revenue = Number(item.totalAmount ?? 0);

    const catEntry = categoryMap.get(catId) ?? {
      categoryId: catId,
      categoryName: catName,
      units: 0,
      revenue: 0,
    };
    catEntry.units += item.quantity;
    catEntry.revenue += revenue;
    categoryMap.set(catId, catEntry);

    const prodEntry = productMap.get(item.product.id) ?? {
      productId: item.product.id,
      sku: item.product.sku,
      name: item.product.name,
      categoryName: catName,
      units: 0,
      revenue: 0,
    };
    prodEntry.units += item.quantity;
    prodEntry.revenue += revenue;
    productMap.set(item.product.id, prodEntry);
  }

  const byCategory = [...categoryMap.values()].sort((a, b) => b.revenue - a.revenue);
  const topProducts = [...productMap.values()]
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 8);

  return {
    today: {
      sales: todaySales,
      revenue: Number(todayRevenue._sum.totalAmount ?? 0),
      retainedSales: retainedSalesToday,
    },
    counters: {
      activeProducts,
      lowStock: lowStock.length,
      expiringBatches,
      expiredBatches,
      openCashSessions,
      pendingAlerts,
    },
    lowStock: lowStock.slice(0, 10),
    byCategory,
    topProducts,
  };
};

// ======================================================
// REPORTE DE VENTAS (CON FILTROS OBLIGATORIOS)
// ======================================================

export const salesReport = async (query: SalesReportQuery) => {
  const resolved = resolveDateRange(query);
  const saleDate = dateFilter(resolved.from, resolved.to);

  const seller = query.sellerId
    ? await prisma.user.findUnique({
        where: { id: query.sellerId },
        select: { id: true, firstName: true, lastName: true, username: true },
      })
    : null;

  const sales = await prisma.sale.findMany({
    where: {
      status: "COMPLETED",
      ...(saleDate ? { saleDate } : {}),
      ...(query.sellerId ? { sellerId: query.sellerId } : {}),
      ...(query.condition
        ? { items: { some: { saleCondition: query.condition } } }
        : {}),
      ...(query.documentType
        ? { taxDocument: { type: query.documentType } }
        : {}),
    },
    include: {
      seller: { select: { id: true, username: true, firstName: true, lastName: true } },
      validatedBy: {
        select: { id: true, username: true, firstName: true, lastName: true },
      },
      taxDocument: { select: { type: true, status: true, folio: true } },
      items: {
        select: {
          productId: true,
          quantity: true,
          saleCondition: true,
          totalAmount: true,
          product: { select: { id: true, sku: true, name: true } },
        },
      },
      payments: { select: { method: true, amount: true } },
    },
    orderBy: { saleDate: "desc" },
  });

  type ConditionBucket = {
    label: string;
    lines: number;
    units: number;
    total: number;
  };

  const byCondition: {
    NONE: ConditionBucket;
    SIMPLE: ConditionBucket;
    RETAINED: ConditionBucket;
  } = {
    NONE: { label: getConditionLabel("NONE"), lines: 0, units: 0, total: 0 },
    SIMPLE: { label: getConditionLabel("SIMPLE"), lines: 0, units: 0, total: 0 },
    RETAINED: {
      label: getConditionLabel("RETAINED"),
      lines: 0,
      units: 0,
      total: 0,
    },
  };

  for (const sale of sales) {
    for (const item of sale.items) {
      const bucket =
        item.saleCondition === "RETAINED"
          ? byCondition.RETAINED
          : item.saleCondition === "SIMPLE"
            ? byCondition.SIMPLE
            : byCondition.NONE;

      bucket.lines += 1;
      bucket.units += item.quantity;
      bucket.total += Number(item.totalAmount);
    }
  }

  return {
    filters: {
      range: resolved.label,
      rangeKey: resolved.key,
      from: resolved.from?.toISOString() ?? null,
      to: resolved.to?.toISOString() ?? null,
      condition: query.condition ?? null,
      conditionLabel: query.condition
        ? getConditionLabel(query.condition)
        : "Todas",
      sellerId: query.sellerId ?? null,
      sellerName: seller
        ? `${seller.firstName} ${seller.lastName} (${seller.username})`
        : "Todos",
      documentType: query.documentType ?? null,
      documentTypeLabel: query.documentType
        ? getDocumentTypeLabel(query.documentType)
        : "Todos",
    },
    summary: {
      count: sales.length,
      total: sales.reduce((sum, sale) => sum + Number(sale.totalAmount), 0),
      discounts: sales.reduce(
        (sum, sale) => sum + Number(sale.discountAmount),
        0,
      ),
      items: sales.reduce((sum, sale) => sum + sale.items.length, 0),
      byCondition,
    },
    sales,
  };
};

// ======================================================
// INVENTARIO
// ======================================================

export const inventoryReport = async () => {
  const now = new Date();
  const products = await prisma.product.findMany({
    where: { isActive: true },
    include: {
      category: true,
      batches: {
        include: { stocks: { include: { location: true } } },
        orderBy: { expirationDate: "asc" },
      },
    },
    orderBy: { name: "asc" },
  });

  return products.map((product) => {
    const stock = product.batches.reduce((sum, batch) => {
      if (batch.isBlocked || batch.expirationDate <= now) {
        return sum;
      }
      return (
        sum +
        batch.stocks.reduce((inner, item) => {
          if (!item.location.isActive || item.location.type === "QUARANTINE") {
            return inner;
          }
          return inner + Math.max(0, item.quantity - item.reservedQuantity);
        }, 0)
      );
    }, 0);

    return {
      id: product.id,
      sku: product.sku,
      name: product.name,
      category: product.category.name,
      prescriptionType: product.prescriptionType,
      prescriptionTypeLabel: getConditionLabel(product.prescriptionType),
      minimumStock: product.minimumStock,
      stock,
      lowStock: stock <= product.minimumStock,
      batches: product.batches,
    };
  });
};

// ======================================================
// COMPRAS / CAJA / CONTROLADOS / VENCIMIENTOS
// ======================================================

export const purchasesReport = async (query: DateRangeQuery) => {
  const resolved = resolveDateRange(query);
  const orderDate = dateFilter(resolved.from, resolved.to);

  const orders = await prisma.purchaseOrder.findMany({
    where: orderDate ? { orderDate } : {},
    include: { supplier: true, details: { include: { product: true } } },
    orderBy: { orderDate: "desc" },
  });

  return {
    filters: {
      range: resolved.label,
      rangeKey: resolved.key,
      from: resolved.from?.toISOString() ?? null,
      to: resolved.to?.toISOString() ?? null,
    },
    count: orders.length,
    total: orders.reduce((sum, order) => sum + Number(order.totalAmount), 0),
    orders,
  };
};

export const cashReport = async (query: DateRangeQuery) => {
  const resolved = resolveDateRange(query);
  const openedAt = dateFilter(resolved.from, resolved.to);

  const sessions = await prisma.cashSession.findMany({
    where: openedAt ? { openedAt } : {},
    include: {
      cashRegister: true,
      openedBy: { select: { username: true, firstName: true, lastName: true } },
      closedBy: { select: { username: true, firstName: true, lastName: true } },
      movements: true,
      _count: { select: { sales: true } },
    },
    orderBy: { openedAt: "desc" },
  });

  return {
    filters: {
      range: resolved.label,
      rangeKey: resolved.key,
      from: resolved.from?.toISOString() ?? null,
      to: resolved.to?.toISOString() ?? null,
    },
    count: sessions.length,
    sessions,
  };
};

export const controlledReport = async (query: DateRangeQuery) => {
  const resolved = resolveDateRange(query);
  const occurredAt = dateFilter(resolved.from, resolved.to);

  const [records, allChronological] = await prisma.$transaction([
    prisma.controlledDrugRecord.findMany({
      where: occurredAt ? { occurredAt } : {},
      include: {
        product: {
          select: {
            id: true,
            sku: true,
            name: true,
            prescriptionType: true,
            controlledCategory: true,
          },
        },
        batch: { select: { id: true, batchNumber: true, expirationDate: true } },
        sale: { select: { id: true, code: true, saleDate: true } },
        user: { select: { username: true, firstName: true, lastName: true } },
        prescription: {
          select: {
            id: true,
            code: true,
            format: true,
            patientRut: true,
            patientName: true,
            prescriberName: true,
            prescriberRut: true,
            prescriberLicense: true,
          },
        },
      },
      orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    }),
    prisma.controlledDrugRecord.findMany({
      select: {
        id: true,
        productId: true,
        movementType: true,
        status: true,
        quantity: true,
      },
      orderBy: [{ occurredAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    }),
  ]);

  const ledger = computeControlledLedger(allChronological);
  const enrichedRecords = records.map((record) => {
    const entry = ledger.get(record.id);
    return {
      ...record,
      folioNumber: entry?.folioNumber ?? null,
      folioCode: entry?.folioCode ?? null,
      previousBalance: entry?.previousBalance ?? 0,
      entryQuantity: entry?.entryQuantity ?? 0,
      exitQuantity: entry?.exitQuantity ?? 0,
      resultingBalance: entry?.resultingBalance ?? 0,
    };
  });

  return {
    filters: {
      range: resolved.label,
      rangeKey: resolved.key,
      from: resolved.from?.toISOString() ?? null,
      to: resolved.to?.toISOString() ?? null,
    },
    count: enrichedRecords.length,
    records: enrichedRecords,
  };
};

export const expirationsReport = async (query: DateRangeQuery) => {
  const resolved = resolveDateRange(query);
  const occurredAt = dateFilter(resolved.from, resolved.to);

  const movements = await prisma.inventoryMovement.findMany({
    where: { type: "EXPIRED", ...(occurredAt ? { occurredAt } : {}) },
    include: {
      product: { select: { id: true, sku: true, name: true } },
      batch: {
        select: {
          id: true,
          batchNumber: true,
          expirationDate: true,
          blockReason: true,
        },
      },
      originLocation: { select: { id: true, name: true } },
      user: { select: { username: true, firstName: true, lastName: true } },
    },
    orderBy: { occurredAt: "desc" },
  });

  return {
    filters: {
      range: resolved.label,
      rangeKey: resolved.key,
      from: resolved.from?.toISOString() ?? null,
      to: resolved.to?.toISOString() ?? null,
    },
    count: movements.length,
    removedUnits: movements.reduce((sum, movement) => sum + movement.quantity, 0),
    movements,
  };
};

// ======================================================
// AUDITORÍA
// ======================================================

export const auditLogs = async (query: AuditQuery) => {
  const { page, limit, module, action, userId, from, to, search } = query;
  const { skip, take } = getPagination(page, limit);

  const where = {
    ...(module ? { module } : {}),
    ...(action ? { action } : {}),
    ...(userId ? { userId } : {}),
    ...(from || to
      ? {
          createdAt: {
            ...(from ? { gte: from } : {}),
            ...(to ? { lte: to } : {}),
          },
        }
      : {}),
    ...(search
      ? {
          OR: [
            {
              description: { contains: search, mode: "insensitive" as const },
            },
            { entity: { contains: search, mode: "insensitive" as const } },
            {
              user: {
                username: { contains: search, mode: "insensitive" as const },
              },
            },
          ],
        }
      : {}),
  };

  const [items, total] = await prisma.$transaction([
    prisma.auditLog.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            username: true,
            firstName: true,
            lastName: true,
            role: { select: { code: true, name: true } },
          },
        },
      },
      skip,
      take,
      orderBy: { createdAt: "desc" },
    }),
    prisma.auditLog.count({ where }),
  ]);

  return { items, meta: paginationMeta(page, limit, total) };
};

export const sellerOptions = async () => {
  const sellers = await prisma.user.findMany({
    where: { sales: { some: { status: "COMPLETED" } } },
    select: { id: true, firstName: true, lastName: true, username: true },
    orderBy: { username: "asc" },
  });

  return { sellers };
};

export const auditOptions = async () => {
  const [moduleGroups, actionGroups, userGroups] = await Promise.all([
    prisma.auditLog.groupBy({ by: ["module"], orderBy: { module: "asc" } }),
    prisma.auditLog.groupBy({ by: ["action"], orderBy: { action: "asc" } }),
    prisma.auditLog.groupBy({ by: ["userId"], where: { userId: { not: null } } }),
  ]);

  const users = await prisma.user.findMany({
    where: {
      id: {
        in: userGroups
          .map((group) => group.userId)
          .filter((id): id is string => Boolean(id)),
      },
    },
    select: {
      id: true,
      username: true,
      firstName: true,
      lastName: true,
      role: { select: { code: true, name: true } },
    },
    orderBy: { username: "asc" },
  });

  return {
    modules: moduleGroups.map((group) => group.module),
    actions: actionGroups.map((group) => group.action),
    users,
  };
};
