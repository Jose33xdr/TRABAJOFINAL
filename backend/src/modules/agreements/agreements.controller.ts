import type { Request, Response } from "express";
import { getRouteParam } from "../../utils/routeParam.js";
import {
  agreementCreateSchema,
  agreementQuerySchema,
  agreementUpdateSchema,
  agreementValidateSchema,
} from "./agreements.schemas.js";
import * as service from "./agreements.service.js";

export const listAgreementsController = async (req: Request, res: Response) => {
  const result = await service.listAgreements(agreementQuerySchema.parse(req.query));
  res.json({ ok: true, ...result });
};

export const getAgreementController = async (req: Request, res: Response) => {
  const agreement = await service.getAgreement(getRouteParam(req, "id"));
  res.json({ ok: true, agreement });
};

export const createAgreementController = async (req: Request, res: Response) => {
  const agreement = await service.createAgreement(agreementCreateSchema.parse(req.body));
  res.status(201).json({ ok: true, agreement });
};

export const updateAgreementController = async (req: Request, res: Response) => {
  const agreement = await service.updateAgreement(
    getRouteParam(req, "id"),
    agreementUpdateSchema.parse(req.body),
  );
  res.json({ ok: true, agreement });
};

export const deleteAgreementController = async (req: Request, res: Response) => {
  const agreement = await service.deleteAgreement(getRouteParam(req, "id"));
  res.json({ ok: true, agreement });
};

export const validateAgreementController = async (req: Request, res: Response) => {
  const coverage = await service.validateAgreementCoverage(
    agreementValidateSchema.parse(req.body),
  );
  res.json({ ok: true, coverage });
};
