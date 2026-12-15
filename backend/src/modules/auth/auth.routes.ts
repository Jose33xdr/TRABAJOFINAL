import { Router } from "express";
import { rateLimit } from "express-rate-limit";

import { env } from "../../config/env.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { authenticate } from "../../middlewares/authenticate.js";
import {
  loginController,
  logoutController,
  meController,
  refreshController,
} from "./auth.controller.js";

export const authRouter = Router();

/*
 * Límite adicional sobre el login. Complementa el bloqueo por cuenta de
 * auth.service.ts (5 intentos fallidos, 15 minutos): aquí se corta la ráfaga
 * por IP antes de que llegue al servicio. No se aplica en pruebas.
 */
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  skip: () => env.NODE_ENV === "test",
  message: {
    ok: false,
    error: { message: "Demasiados intentos de inicio de sesión. Espera unos minutos." },
  },
});

authRouter.post("/login", loginLimiter, asyncHandler(loginController));
authRouter.post("/refresh", asyncHandler(refreshController));
authRouter.post("/logout", asyncHandler(logoutController));
authRouter.get("/me", authenticate, asyncHandler(meController));
