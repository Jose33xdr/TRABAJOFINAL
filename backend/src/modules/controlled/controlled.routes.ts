import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { requirePermission } from "../../middlewares/authorize.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { listControlledController } from "./controlled.controller.js";

export const controlledRouter = Router();

controlledRouter.use(authenticate);

// Solo lectura: los movimientos internos no se editan desde esta API.
controlledRouter.get(
  "/",
  requirePermission("controlled.read"),
  asyncHandler(listControlledController),
);
