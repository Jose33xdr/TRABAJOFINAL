import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { requirePermission } from "../../middlewares/authorize.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import {
  cancelSaleController,
  checkoutController,
  getSaleController,
  listSalesController,
} from "./sales.controller.js";
import {
  downloadPrescriptionFileController,
  receivePrescriptionFile,
  uploadPrescriptionFileController,
} from "./prescription-files.controller.js";

export const salesRouter = Router();

salesRouter.use(authenticate);

salesRouter.post(
  "/prescription-document",
  requirePermission("sales.create"),
  receivePrescriptionFile,
  asyncHandler(uploadPrescriptionFileController),
);
salesRouter.get(
  "/:id/prescription-document",
  requirePermission("sales.read"),
  asyncHandler(downloadPrescriptionFileController),
);
salesRouter.get("/", requirePermission("sales.read"), asyncHandler(listSalesController));
salesRouter.get("/:id", requirePermission("sales.read"), asyncHandler(getSaleController));
salesRouter.post("/checkout", requirePermission("sales.create"), asyncHandler(checkoutController));
salesRouter.post("/:id/cancel", requirePermission("sales.cancel"), asyncHandler(cancelSaleController));
