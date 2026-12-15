import type { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { ApiError } from "../../utils/ApiError.js";
import { getPagination, paginationMeta } from "../../utils/pagination.js";
import type {
  agreementCreateSchema,
  agreementQuerySchema,
  agreementUpdateSchema,
  agreementValidateSchema,
} from "./agreements.schemas.js";

type AgreementCreate = z.infer<typeof agreementCreateSchema>;
type AgreementUpdate = z.infer<typeof agreementUpdateSchema>;
type AgreementQuery = z.infer<typeof agreementQuerySchema>;
type AgreementValidate = z.infer<typeof agreementValidateSchema>;

const roundMoney = (value: number) => Math.round(value);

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
    }),
    prisma.healthAgreement.count({ where }),
  ]);

  return { items, meta: paginationMeta(page, limit, total) };
};

export const getAgreement = async (id: string) => {
  const agreement = await prisma.healthAgreement.findUnique({ where: { id } });
  if (!agreement) throw new ApiError(404, "Convenio no encontrado");
  return agreement;
};

export const createAgreement = async (input: AgreementCreate) => {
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
      validFrom: input.validFrom ?? null,
      validTo: input.validTo ?? null,
      isActive: input.isActive,
    },
  });
};

export const updateAgreement = async (id: string, input: AgreementUpdate) => {
  const current = await getAgreement(id);
  const nextFrom = input.validFrom !== undefined ? input.validFrom : current.validFrom;
  const nextTo = input.validTo !== undefined ? input.validTo : current.validTo;

  if (nextFrom && nextTo && nextTo < nextFrom) {
    throw new ApiError(
      400,
      "La fecha de término del convenio no puede ser anterior a la fecha de inicio",
    );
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
      ...(input.validFrom !== undefined ? { validFrom: input.validFrom } : {}),
      ...(input.validTo !== undefined ? { validTo: input.validTo } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  });
};

export const deleteAgreement = async (id: string) => {
  await getAgreement(id);
  return prisma.healthAgreement.update({
    where: { id },
    data: { isActive: false },
  });
};

export const calculateAgreementCoverage = (
  agreement: {
    isActive: boolean;
    validFrom: Date | null;
    validTo: Date | null;
    discountPercent: unknown;
    maxCoverageAmount: unknown;
    name: string;
  },
  subtotal: number,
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

  const percent = Number(agreement.discountPercent ?? 0);
  const rawDiscount = roundMoney((subtotal * percent) / 100);
  const cap =
    agreement.maxCoverageAmount === null || agreement.maxCoverageAmount === undefined
      ? null
      : Number(agreement.maxCoverageAmount);

  const appliedDiscount =
    cap !== null ? Math.min(rawDiscount, roundMoney(cap), roundMoney(subtotal)) : Math.min(rawDiscount, roundMoney(subtotal));

  return {
    discountPercent: percent,
    maxCoverageAmount: cap,
    appliedDiscount: Math.max(0, appliedDiscount),
  };
};

export const validateAgreementCoverage = async (input: AgreementValidate) => {
  const agreement = await getAgreement(input.agreementId);
  const coverage = calculateAgreementCoverage(agreement, input.subtotal);

  return {
    agreement: {
      id: agreement.id,
      code: agreement.code,
      name: agreement.name,
      providerType: agreement.providerType,
    },
    ...coverage,
  };
};
