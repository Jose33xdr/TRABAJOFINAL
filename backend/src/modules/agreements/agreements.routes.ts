import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { requirePermission } from "../../middlewares/authorize.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import {
  activateAllAgreementsController,
  createAgreementController,
  deleteAgreementController,
  getAgreementController,
  listAgreementsController,
  quoteAgreementController,
  replaceAgreementProductRulesController,
  updateAgreementController,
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
  "/quote",
  requirePermission("agreements.read"),
  asyncHandler(quoteAgreementController),
);
agreementsRouter.post(
  "/",
  requirePermission("agreements.manage"),
  asyncHandler(createAgreementController),
);
agreementsRouter.patch(
  "/activate-all",
  requirePermission("agreements.manage"),
  asyncHandler(activateAllAgreementsController),
);
agreementsRouter.patch(
  "/:id",
  requirePermission("agreements.manage"),
  asyncHandler(updateAgreementController),
);
agreementsRouter.put(
  "/:id/rules",
  requirePermission("agreements.manage"),
  asyncHandler(replaceAgreementProductRulesController),
);
agreementsRouter.delete(
  "/:id",
  requirePermission("agreements.manage"),
  asyncHandler(deleteAgreementController),
);
