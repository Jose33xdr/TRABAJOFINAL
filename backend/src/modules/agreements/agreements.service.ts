import type { z } from "zod";
import type { Prisma } from "../../../generated/prisma/client.js";
import { prisma } from "../../config/prisma.js";
import { ApiError } from "../../utils/ApiError.js";
import { getPagination, paginationMeta } from "../../utils/pagination.js";
import type {
  agreementCreateSchema,
  agreementProductRulesSchema,
  agreementQuerySchema,
  agreementQuoteSchema,
  agreementUpdateSchema,
} from "./agreements.schemas.js";

type AgreementCreate = z.infer<typeof agreementCreateSchema>;
type AgreementUpdate = z.infer<typeof agreementUpdateSchema>;
type AgreementQuery = z.infer<typeof agreementQuerySchema>;
type AgreementQuote = z.infer<typeof agreementQuoteSchema>;
type AgreementProductRules = z.infer<typeof agreementProductRulesSchema>;

const roundMoney = (value: number) => Math.round(value);
const agreementInclude = {
  productRules: {
    include: {
      product: { select: { id: true, sku: true, name: true } },
      category: { select: { id: true, code: true, name: true } },
    },
    orderBy: [{ category: { name: "asc" } }, { product: { name: "asc" } }],
  },
} satisfies Prisma.HealthAgreementInclude;

const chileDateTimeFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Santiago",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const formatParts = (date: Date) => {
  const parts = chileDateTimeFormatter.formatToParts(date);
  const part = (type: string) => Number(parts.find((entry) => entry.type === type)?.value);
  return {
    year: part("year"),
    month: part("month"),
    day: part("day"),
    hour: part("hour"),
    minute: part("minute"),
    second: part("second"),
  };
};

const chileMidnight = (year: number, month: number, day: number) => {
  const targetAsUtc = Date.UTC(year, month - 1, day);
  let timestamp = targetAsUtc;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const local = formatParts(new Date(timestamp));
    const representedAsUtc = Date.UTC(
      local.year,
      local.month - 1,
      local.day,
      local.hour,
      local.minute,
      local.second,
    );
    timestamp += targetAsUtc - representedAsUtc;
  }
  return new Date(timestamp);
};

export const getChileanMonthBounds = (now = new Date()) => {
  const { year, month } = formatParts(now);
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  return {
    start: chileMidnight(year, month, 1),
    end: chileMidnight(nextYear, nextMonth, 1),
  };
};

export const getMonthlyAgreementDiscountUsed = async (
  client: { sale: Pick<Prisma.TransactionClient["sale"], "aggregate"> },
  agreementId: string,
  customerRut: string,
  now = new Date(),
) => {
  const { start, end } = getChileanMonthBounds(now);
  const result = await client.sale.aggregate({
    where: {
      agreementId,
      customerRut,
      status: "COMPLETED",
      saleDate: { gte: start, lt: end },
    },
    _sum: { agreementDiscountAmount: true },
  });
  return roundMoney(Number(result._sum.agreementDiscountAmount ?? 0));
};

const capLineDiscounts = (discounts: number[], cap: number | null) => {
  const total = discounts.reduce((sum, amount) => sum + amount, 0);
  if (cap === null || total <= cap) return discounts;

  const capped = discounts.map((amount) =>
    Math.floor((amount * cap) / total),
  );
  let remainder = cap - capped.reduce((sum, amount) => sum + amount, 0);
  for (let index = 0; index < capped.length && remainder > 0; index += 1) {
    const discount = discounts[index];
    const current = capped[index];
    if (discount !== undefined && current !== undefined && discount > current) {
      capped[index] = current + 1;
      remainder -= 1;
    }
  }
  return capped;
};

export const calculateAgreementLineDiscounts = (
  agreement: {
    name: string;
    isActive: boolean;
    validFrom: Date | null;
    validTo: Date | null;
    maxCoverageAmount: unknown;
    requiresRutValidation: boolean;
    productRules: Array<{
      id: string;
      productId: string | null;
      categoryId: string | null;
      discountPercent: unknown;
      maxCoverageAmount: unknown;
      requiresRutValidation: boolean;
    }>;
  },
  lines: Array<{ productId: string; categoryId: string | null; lineTotal: number }>,
  maxTotalDiscount: number | null = null,
  now = new Date(),
) => {
  if (!agreement.isActive) {
    throw new ApiError(409, `El convenio "${agreement.name}" se encuentra inactivo`);
  }
  if (agreement.validFrom && now < agreement.validFrom) {
    throw new ApiError(409, `El convenio "${agreement.name}" aún no entra en vigencia`);
  }
  if (agreement.validTo && now > agreement.validTo) {
    throw new ApiError(409, `El convenio "${agreement.name}" se encuentra vencido`);
  }

  const matchedRules = lines.map(
    (line) =>
      agreement.productRules.find((rule) => rule.productId === line.productId) ??
      agreement.productRules.find((rule) => rule.categoryId === line.categoryId) ??
      null,
  );
  const requestedDiscounts = lines.map((line, index) => {
    const rule = matchedRules[index];
    if (!rule) return 0;
    const percent = Number(rule.discountPercent);
    if (percent < 0 || percent > 20) {
      throw new ApiError(409, "El porcentaje de una regla debe estar entre 0% y 20%");
    }
    return Math.min(
      roundMoney((Math.max(0, line.lineTotal) * percent) / 100),
      Math.max(0, roundMoney(line.lineTotal)),
    );
  });

  const ruleLineIndexes = new Map<string, number[]>();
  matchedRules.forEach((rule, index) => {
    if (!rule) return;
    const indexes = ruleLineIndexes.get(rule.id) ?? [];
    indexes.push(index);
    ruleLineIndexes.set(rule.id, indexes);
  });

  const lineDiscounts = requestedDiscounts.slice();
  for (const indexes of ruleLineIndexes.values()) {
    const firstIndex = indexes[0];
    if (firstIndex === undefined) continue;
    const rule = matchedRules[firstIndex];
    if (!rule) continue;
    const cap =
      rule.maxCoverageAmount === null || rule.maxCoverageAmount === undefined
        ? null
        : Math.max(0, roundMoney(Number(rule.maxCoverageAmount)));
    const ruleDiscounts = indexes.map((index) => requestedDiscounts[index] ?? 0);
    const capped = capLineDiscounts(ruleDiscounts, cap);
    indexes.forEach((index, lineIndex) => {
      lineDiscounts[index] = capped[lineIndex] ?? 0;
    });
  }

  const agreementCap =
    agreement.maxCoverageAmount === null ||
    agreement.maxCoverageAmount === undefined
      ? null
      : Math.max(0, roundMoney(Number(agreement.maxCoverageAmount)));
  const globallyCapped = capLineDiscounts(lineDiscounts, agreementCap);
  const monthlyCapped = capLineDiscounts(globallyCapped, maxTotalDiscount);

  return {
    lineDiscounts: monthlyCapped,
    totalDiscount: monthlyCapped.reduce((sum, amount) => sum + amount, 0),
    requiresRutValidation:
      agreement.requiresRutValidation ||
      matchedRules.some((rule) => rule?.requiresRutValidation),
  };
};

export const listAgreements = async (query: AgreementQuery) => {
  const { page, limit, search, providerType, active } = query;
  const { skip, take } = getPagination(page, limit);

  const where = {
    ...(providerType ? { providerType } : {}),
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

  const [items, total] = await prisma.$transaction([
    prisma.healthAgreement.findMany({
      where,
      skip,
      take,
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      include: agreementInclude,
    }),
    prisma.healthAgreement.count({ where }),
  ]);

  return { items, meta: paginationMeta(page, limit, total) };
};

export const getAgreement = async (id: string) => {
  const agreement = await prisma.healthAgreement.findUnique({
    where: { id },
    include: agreementInclude,
  });
  if (!agreement) throw new ApiError(404, "Convenio no encontrado");
  return agreement;
};

export const createAgreement = async (input: AgreementCreate) => {
  if (input.isActive) {
    throw new ApiError(
      409,
      "Crea el convenio inactivo, configura sus reglas y luego actívalo",
    );
  }
  if (input.monthlyCoverageLimit != null && !input.requiresRutValidation) {
    throw new ApiError(400, "Un tope mensual requiere validar el RUT del cliente");
  }
  if (input.validFrom && input.validTo && input.validTo < input.validFrom) {
    throw new ApiError(
      400,
      "La fecha de término del convenio no puede ser anterior a la fecha de inicio",
    );
  }

  return prisma.healthAgreement.create({
    data: {
      code: input.code,
      name: input.name,
      providerType: input.providerType,
      description: input.description ?? null,
      discountPercent: input.discountPercent,
      maxCoverageAmount: input.maxCoverageAmount ?? null,
      monthlyCoverageLimit: input.monthlyCoverageLimit ?? null,
      validFrom: input.validFrom ?? null,
      validTo: input.validTo ?? null,
      requiresRutValidation: input.requiresRutValidation,
      isActive: input.isActive,
    },
  });
};

export const replaceAgreementProductRules = async (
  id: string,
  input: AgreementProductRules,
) => {
  await getAgreement(id);
  const productIds = input.rules.flatMap((rule) =>
    rule.productId ? [rule.productId] : [],
  );
  const categoryIds = input.rules.flatMap((rule) =>
    rule.categoryId ? [rule.categoryId] : [],
  );
  if (
    new Set(productIds).size !== productIds.length ||
    new Set(categoryIds).size !== categoryIds.length
  ) {
    throw new ApiError(400, "No repitas un producto o categoría en las reglas");
  }

  const [activeProducts, activeCategories] = await Promise.all([
    prisma.product.count({
      where: { id: { in: productIds }, isActive: true },
    }),
    prisma.category.count({
      where: { id: { in: categoryIds }, isActive: true },
    }),
  ]);
  if (activeProducts !== productIds.length) {
    throw new ApiError(400, "Uno o más productos no existen o están inactivos");
  }
  if (activeCategories !== categoryIds.length) {
    throw new ApiError(400, "Una o más categorías no existen o están inactivas");
  }

  return prisma.$transaction(async (tx) => {
    await tx.healthAgreementProductRule.deleteMany({
      where: { agreementId: id },
    });
    if (input.rules.length > 0) {
      await tx.healthAgreementProductRule.createMany({
        data: input.rules.map((rule) => ({
          agreementId: id,
          productId: rule.productId ?? null,
          categoryId: rule.categoryId ?? null,
          discountPercent: rule.discountPercent,
          maxCoverageAmount: rule.maxCoverageAmount ?? null,
          requiresRutValidation: rule.requiresRutValidation,
        })),
      });
    }
    await tx.healthAgreement.update({
      where: { id },
      data: { isActive: input.rules.length > 0 },
    });

    return tx.healthAgreement.findUniqueOrThrow({
      where: { id },
      include: agreementInclude,
    });
  });
};

export const activateAllAgreements = async () => {
  const result = await prisma.healthAgreement.updateMany({
    where: {
      isActive: false,
      productRules: { some: {} },
    },
    data: { isActive: true },
  });
  return { activatedCount: result.count };
};

export const updateAgreement = async (id: string, input: AgreementUpdate) => {
  const current = await getAgreement(id);
  const nextFrom = input.validFrom !== undefined ? input.validFrom : current.validFrom;
  const nextTo = input.validTo !== undefined ? input.validTo : current.validTo;
  const nextMonthlyLimit =
    input.monthlyCoverageLimit !== undefined
      ? input.monthlyCoverageLimit
      : current.monthlyCoverageLimit;
  const nextRutRequirement =
    input.requiresRutValidation !== undefined
      ? input.requiresRutValidation
      : current.requiresRutValidation;

  if (nextFrom && nextTo && nextTo < nextFrom) {
    throw new ApiError(
      400,
      "La fecha de término del convenio no puede ser anterior a la fecha de inicio",
    );
  }
  if (nextMonthlyLimit != null && !nextRutRequirement) {
    throw new ApiError(400, "Un tope mensual requiere validar el RUT del cliente");
  }
  if (input.isActive === true && !current.isActive) {
    const ruleCount = await prisma.healthAgreementProductRule.count({
      where: { agreementId: id },
    });
    if (ruleCount === 0) {
      throw new ApiError(
        409,
        "Configura al menos una regla por producto o categoría antes de activar el convenio",
      );
    }
  }

  return prisma.healthAgreement.update({
    where: { id },
    data: {
      ...(input.code !== undefined ? { code: input.code } : {}),
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.providerType !== undefined ? { providerType: input.providerType } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.discountPercent !== undefined
        ? { discountPercent: input.discountPercent }
        : {}),
      ...(input.maxCoverageAmount !== undefined
        ? { maxCoverageAmount: input.maxCoverageAmount }
        : {}),
      ...(input.monthlyCoverageLimit !== undefined
        ? { monthlyCoverageLimit: input.monthlyCoverageLimit }
        : {}),
      ...(input.requiresRutValidation !== undefined
        ? { requiresRutValidation: input.requiresRutValidation }
        : {}),
      ...(input.validFrom !== undefined ? { validFrom: input.validFrom } : {}),
      ...(input.validTo !== undefined ? { validTo: input.validTo } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  });
};

export const deleteAgreement = async (id: string) => {
  await getAgreement(id);
  const [sales, patients] = await Promise.all([
    prisma.sale.count({ where: { agreementId: id } }),
    prisma.patient.count({ where: { agreementId: id } }),
  ]);
  if (sales > 0 || patients > 0) {
    throw new ApiError(
      409,
      "Este convenio tiene ventas o pacientes asociados. Desactívalo para conservar el historial.",
    );
  }
  return prisma.healthAgreement.delete({ where: { id } });
};

export const quoteAgreementCoverage = async (input: AgreementQuote) => {
  const agreement = await getAgreement(input.agreementId);
  const productIds = [...new Set(input.items.map((item) => item.productId))];
  const products = await prisma.product.findMany({
    where: { id: { in: productIds }, isActive: true },
    select: { id: true, categoryId: true, salePrice: true },
  });
  if (products.length !== productIds.length) {
    throw new ApiError(400, "Uno o más productos no existen o están inactivos");
  }

  const productById = new Map(products.map((product) => [product.id, product]));
  const lines = input.items.map((item) => {
    const product = productById.get(item.productId)!;
    const lineGross = roundMoney(Number(product.salePrice) * item.quantity);
    if (item.discountAmount > lineGross) {
      throw new ApiError(400, "El descuento manual supera el total de una línea");
    }
    return {
      productId: item.productId,
      categoryId: product.categoryId,
      lineTotal: roundMoney(lineGross - item.discountAmount),
    };
  });

  const baseCoverage = calculateAgreementLineDiscounts(agreement, lines);
  if (baseCoverage.requiresRutValidation && !input.customerRut) {
    throw new ApiError(400, "Este convenio requiere el RUT del cliente");
  }

  let monthlyRemaining: number | null = null;
  if (agreement.monthlyCoverageLimit !== null && agreement.monthlyCoverageLimit !== undefined) {
    if (!input.customerRut) {
      throw new ApiError(400, "Ingresa el RUT para consultar el tope mensual del convenio");
    }
    const monthlyLimit = roundMoney(Number(agreement.monthlyCoverageLimit));
    const monthlyUsed = await getMonthlyAgreementDiscountUsed(
      prisma,
      agreement.id,
      input.customerRut,
    );
    monthlyRemaining = Math.max(0, monthlyLimit - monthlyUsed);
  }

  const coverage = calculateAgreementLineDiscounts(
    agreement,
    lines,
    monthlyRemaining,
  );
  const totalBeforeAgreement = lines.reduce(
    (sum, line) => sum + line.lineTotal,
    0,
  );

  return {
    agreement: {
      id: agreement.id,
      code: agreement.code,
      name: agreement.name,
      providerType: agreement.providerType,
    },
    lineDiscounts: input.items.map((item, index) => ({
      productId: item.productId,
      discountAmount: coverage.lineDiscounts[index] ?? 0,
    })),
    appliedDiscount: coverage.totalDiscount,
    monthlyRemaining,
    requiresRutValidation: coverage.requiresRutValidation,
    totalAmount: Math.max(0, totalBeforeAgreement - coverage.totalDiscount),
  };
};
