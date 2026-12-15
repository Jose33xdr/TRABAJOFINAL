import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { requirePermission } from "../../middlewares/authorize.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import {
  createAgreementController,
  deleteAgreementController,
  getAgreementController,
  listAgreementsController,
  updateAgreementController,
  validateAgreementController,
} from "./agreements.controller.js";

export const agreementsRouter = Router();

agreementsRouter.use(authenticate);

agreementsRouter.get(
  "/",
  requirePermission("agreements.read"),
  asyncHandler(listAgreementsController),
);
agreementsRouter.get(
  "/:id",
  requirePermission("agreements.read"),
  asyncHandler(getAgreementController),
);
agreementsRouter.post(
  "/validate-coverage",
  requirePermission("agreements.read"),
  asyncHandler(validateAgreementController),
);
agreementsRouter.post(
  "/",
  requirePermission("agreements.manage"),
  asyncHandler(createAgreementController),
);
agreementsRouter.patch(
  "/:id",
  requirePermission("agreements.manage"),
  asyncHandler(updateAgreementController),
);
agreementsRouter.delete(
  "/:id",
  requirePermission("agreements.manage"),
  asyncHandler(deleteAgreementController),
);
