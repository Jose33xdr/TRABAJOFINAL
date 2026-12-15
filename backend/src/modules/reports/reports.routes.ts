import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { requirePermission } from "../../middlewares/authorize.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import * as c from "./reports.controller.js";

export const reportsRouter = Router();
reportsRouter.use(authenticate);

reportsRouter.get("/dashboard", requirePermission("reports.read"), asyncHandler(c.dashboard));
reportsRouter.get("/sales", requirePermission("reports.read"), asyncHandler(c.sales));
reportsRouter.get("/inventory", requirePermission("reports.read"), asyncHandler(c.inventory));
reportsRouter.get("/purchases", requirePermission("reports.read"), asyncHandler(c.purchases));
reportsRouter.get("/cash", requirePermission("reports.read"), asyncHandler(c.cash));
reportsRouter.get("/controlled", requirePermission("reports.read"), asyncHandler(c.controlled));
reportsRouter.get("/expirations", requirePermission("reports.read"), asyncHandler(c.expirations));

// Exportaciones: exigen filtros de fecha (preset o desde/hasta).
reportsRouter.get("/sales.xlsx", requirePermission("reports.export"), asyncHandler(c.salesExcel));
reportsRouter.get("/sales.pdf", requirePermission("reports.export"), asyncHandler(c.salesPdf));
reportsRouter.get("/inventory.xlsx", requirePermission("reports.export"), asyncHandler(c.inventoryExcel));
reportsRouter.get("/inventory.pdf", requirePermission("reports.export"), asyncHandler(c.inventoryPdf));
reportsRouter.get("/purchases.xlsx", requirePermission("reports.export"), asyncHandler(c.purchasesExcel));
reportsRouter.get("/purchases.pdf", requirePermission("reports.export"), asyncHandler(c.purchasesPdf));
reportsRouter.get("/cash.xlsx", requirePermission("reports.export"), asyncHandler(c.cashExcel));
reportsRouter.get("/cash.pdf", requirePermission("reports.export"), asyncHandler(c.cashPdf));
reportsRouter.get("/controlled.xlsx", requirePermission("reports.export"), asyncHandler(c.controlledExcel));
reportsRouter.get("/controlled.pdf", requirePermission("reports.export"), asyncHandler(c.controlledPdf));
reportsRouter.get("/expirations.xlsx", requirePermission("reports.export"), asyncHandler(c.expirationsExcel));
reportsRouter.get("/expirations.pdf", requirePermission("reports.export"), asyncHandler(c.expirationsPdf));

reportsRouter.get("/audit", requirePermission("audit.read"), asyncHandler(c.audit));
reportsRouter.get("/audit/options", requirePermission("audit.read"), asyncHandler(c.auditOptions));

// Vendedores con ventas completadas (para filtros de reportes).
reportsRouter.get("/sellers", requirePermission("reports.read"), asyncHandler(c.sellers));
