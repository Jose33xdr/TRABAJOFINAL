import type { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { getPagination, paginationMeta } from "../../utils/pagination.js";
import { computeControlledLedger } from "./controlled.ledger.js";
import type { controlledQuerySchema } from "./controlled.schemas.js";

type ControlledQuery = z.infer<typeof controlledQuerySchema>;

/**
 * Libro interno ampliado de medicamentos controlados (Libro ISP).
 *
 * Es una bitácora de solo lectura alimentada automáticamente por las
 * operaciones del sistema, con folio correlativo, saldos por producto y
 * respaldo de receta/prescriptor cuando aplica. No sustituye ni se integra
 * automáticamente con una plataforma oficial del ISP.
 */
export const listControlledRecords = async (query: ControlledQuery) => {
  const {
    page,
    limit,
    search,
    productId,
    batchId,
    movementType,
    status,
    controlledCategory,
    from,
    to,
  } = query;
  const { skip, take } = getPagination(page, limit);

  const where = {
    ...(productId ? { productId } : {}),
    ...(batchId ? { batchId } : {}),
    ...(movementType ? { movementType } : {}),
    ...(status ? { status } : {}),
    ...(controlledCategory
      ? { product: { controlledCategory } }
      : {}),
    ...(from || to
      ? {
          occurredAt: {
            ...(from ? { gte: from } : {}),
            ...(to ? { lte: to } : {}),
          },
        }
      : {}),
    ...(search
      ? {
          OR: [
            {
              recordNumber: { contains: search, mode: "insensitive" as const },
            },
            {
              product: {
                name: { contains: search, mode: "insensitive" as const },
              },
            },
            {
              user: {
                username: { contains: search, mode: "insensitive" as const },
              },
            },
            {
              prescription: {
                code: { contains: search, mode: "insensitive" as const },
              },
            },
            {
              prescription: {
                patientRut: { contains: search, mode: "insensitive" as const },
              },
            },
            {
              prescription: {
                patientName: { contains: search, mode: "insensitive" as const },
              },
            },
            {
              prescription: {
                prescriberName: { contains: search, mode: "insensitive" as const },
              },
            },
          ],
        }
      : {}),
  };

  const [items, total, allChronological] = await prisma.$transaction([
    prisma.controlledDrugRecord.findMany({
      where,
      include: {
        product: {
          select: {
            id: true,
            sku: true,
            name: true,
            productType: true,
            prescriptionType: true,
            controlledCategory: true,
          },
        },
        batch: { select: { id: true, batchNumber: true, expirationDate: true } },
        user: {
          select: { id: true, firstName: true, lastName: true, username: true },
        },
        sale: { select: { id: true, code: true, saleDate: true } },
        prescription: {
          select: {
            id: true,
            code: true,
            format: true,
            condition: true,
            status: true,
            patientRut: true,
            patientName: true,
            prescriberName: true,
            prescriberRut: true,
            prescriberLicense: true,
            issuedAt: true,
            expiresAt: true,
          },
        },
      },
      skip,
      take,
      orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    }),
    prisma.controlledDrugRecord.count({ where }),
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

  const enrichedItems = items.map((item) => {
    const entry = ledger.get(item.id);
    return {
      ...item,
      folioNumber: entry?.folioNumber ?? null,
      folioCode: entry?.folioCode ?? null,
      previousBalance: entry?.previousBalance ?? 0,
      entryQuantity: entry?.entryQuantity ?? 0,
      exitQuantity: entry?.exitQuantity ?? 0,
      resultingBalance: entry?.resultingBalance ?? 0,
    };
  });

  return { items: enrichedItems, meta: paginationMeta(page, limit, total) };
};
