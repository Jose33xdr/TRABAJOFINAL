import { prisma } from "../config/prisma.js";

export type ExpirationRunResult = {
  processedBatches: number;
  removedUnits: number;
  skipped: boolean;
};

// Evita ejecutar la verificación en cada request; como máximo una vez por minuto.
const RUN_INTERVAL_MS = 60_000;

let lastRunAt = 0;
let inFlight: Promise<ExpirationRunResult> | null = null;

const formatDate = (date: Date) => date.toISOString().slice(0, 10);

const findAuditUser = async () => {
  const admin = await prisma.user.findFirst({
    where: { status: "ACTIVE", role: { code: "ADMIN" } },
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });

  if (admin) return admin;

  return prisma.user.findFirst({
    where: { status: "ACTIVE" },
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });
};

const run = async (): Promise<ExpirationRunResult> => {
  const now = new Date();

  // Lotes vencidos que aún tengan stock disponible o que no estén bloqueados.
  const batches = await prisma.batch.findMany({
    where: {
      expirationDate: { lte: now },
      OR: [
        { isBlocked: false },
        {
          stocks: {
            some: {
              OR: [{ quantity: { gt: 0 } }, { reservedQuantity: { gt: 0 } }],
            },
          },
        },
      ],
    },
    include: {
      product: { select: { id: true, name: true, sku: true } },
      stocks: {
        where: {
          OR: [{ quantity: { gt: 0 } }, { reservedQuantity: { gt: 0 } }],
        },
        include: { location: { select: { id: true, name: true } } },
      },
    },
  });

  if (batches.length === 0) {
    return { processedBatches: 0, removedUnits: 0, skipped: false };
  }

  const auditUser = await findAuditUser();
  if (!auditUser) {
    // Sin usuarios no se pueden registrar movimientos; se evita un estado
    // inconsistente y se reintenta en la próxima ejecución.
    return { processedBatches: 0, removedUnits: 0, skipped: false };
  }

  let removedUnits = 0;

  for (const batch of batches) {
    const units = batch.stocks.reduce((sum, stock) => sum + stock.quantity, 0);
    removedUnits += units;

    await prisma.$transaction(async (tx) => {
      for (const stock of batch.stocks) {
        if (stock.quantity > 0) {
          await tx.inventoryMovement.create({
            data: {
              type: "EXPIRED",
              productId: batch.productId,
              batchId: batch.id,
              originLocationId: stock.locationId,
              quantity: stock.quantity,
              referenceType: "EXPIRATION",
              referenceId: batch.id,
              reason: `Baja automática por vencimiento (lote ${batch.batchNumber}, vence ${formatDate(batch.expirationDate)})`,
              userId: auditUser.id,
            },
          });
        }

        await tx.inventoryStock.update({
          where: { id: stock.id },
          data: { quantity: 0, reservedQuantity: 0 },
        });
      }

      await tx.batch.update({
        where: { id: batch.id },
        data: {
          isBlocked: true,
          blockReason: "Medicamento vencido",
        },
      });

      await tx.auditLog.create({
        data: {
          userId: auditUser.id,
          action: "UPDATE",
          module: "inventory",
          entity: "batch",
          entityId: batch.id,
          description: `Baja automática por vencimiento: ${batch.product.name} lote ${batch.batchNumber}`,
          newValues: {
            productId: batch.productId,
            sku: batch.product.sku,
            batchNumber: batch.batchNumber,
            expirationDate: batch.expirationDate.toISOString(),
            removedUnits: units,
            locations: batch.stocks.map((stock) => ({
              location: stock.location.name,
              quantity: stock.quantity,
            })),
          },
        },
      });

      const existingAlert = await tx.alert.findFirst({
        where: {
          type: "EXPIRED",
          status: { in: ["PENDING", "READ"] },
          productId: batch.productId,
          batchId: batch.id,
        },
      });

      const title = `Lote vencido: ${batch.product.name}`;
      const message = `Lote ${batch.batchNumber} venció el ${formatDate(
        batch.expirationDate,
      )}. Se retiraron ${units} unidades del stock disponible.`;

      if (existingAlert) {
        await tx.alert.update({
          where: { id: existingAlert.id },
          data: { title, message },
        });
      } else {
        await tx.alert.create({
          data: {
            type: "EXPIRED",
            status: "PENDING",
            title,
            message,
            productId: batch.productId,
            batchId: batch.id,
            createdById: auditUser.id,
          },
        });
      }
    });
  }

  return { processedBatches: batches.length, removedUnits, skipped: false };
};

/**
 * Marca como vencidos los lotes cuya fecha de vencimiento ya pasó:
 *  - bloquea el lote y deja stock en 0 (vitrina y bodega),
 *  - registra el movimiento de baja y la bitácora de auditoría,
 *  - genera una alerta de vencimiento.
 *
 * Se ejecuta al iniciar el servidor, cada 6 horas y en tiempo real antes de
 * consultar inventario o cerrar una venta (con throttling de 1 minuto).
 */
export const processExpiredBatches = async (
  force = false,
): Promise<ExpirationRunResult> => {
  if (!force && Date.now() - lastRunAt < RUN_INTERVAL_MS) {
    return { processedBatches: 0, removedUnits: 0, skipped: true };
  }

  if (inFlight) return inFlight;

  inFlight = run();

  try {
    const result = await inFlight;
    lastRunAt = Date.now();
    return result;
  } finally {
    inFlight = null;
  }
};

export const startExpirationScheduler = () => {
  const runScheduled = async () => {
    try {
      await processExpiredBatches(true);
    } catch (error) {
      console.error("No se pudo procesar el vencimiento de lotes:", error);
    }
  };

  void runScheduled();

  const SIX_HOURS = 6 * 60 * 60 * 1000;
  const timer = setInterval(() => {
    void runScheduled();
  }, SIX_HOURS);

  timer.unref?.();
  return timer;
};
