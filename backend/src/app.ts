import cors from "cors";
import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import morgan from "morgan";

import { env } from "./config/env.js";
import { auditRequest } from "./middlewares/auditRequest.js";
import { errorHandler } from "./middlewares/errorHandler.js";
import { notFound } from "./middlewares/notFound.js";
import { apiRouter } from "./routes/index.js";

export const app = express();

app.disable("x-powered-by");

// Detrás de un proxy local (por ejemplo ngrok) la IP real llega en
// X-Forwarded-For. Solo se confía en el loopback para que un cliente remoto no
// pueda falsificar la cabecera y eludir el límite de solicitudes.
app.set("trust proxy", "loopback");

app.use(helmet());

const allowedOrigins = env.CORS_ORIGIN
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const isOriginAllowed = (origin?: string) =>
  !origin || allowedOrigins.includes(origin);

/*
 * Un origen no declarado se rechaza con 403 antes de llegar a CORS. Antes se
 * lanzaba un error que terminaba como 500 y ensuciaba los registros; el
 * navegador bloquea igual, pero la respuesta ahora es explícita y consistente.
 */
app.use((req, res, next) => {
  if (!isOriginAllowed(req.headers.origin)) {
    res.status(403).json({
      ok: false,
      error: { message: "Origen no permitido por CORS" },
    });
    return;
  }

  next();
});

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  }),
);

/*
 * Límite general de solicitudes por IP. Se desactiva en pruebas para no alterar
 * el comportamiento de la suite. El login tiene además un límite propio en
 * auth.routes.ts y un bloqueo por cuenta en auth.service.ts.
 */
if (env.NODE_ENV !== "test") {
  app.use(
    "/api",
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 600,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        ok: false,
        error: { message: "Demasiadas solicitudes. Intenta nuevamente en unos minutos." },
      },
    }),
  );
}

app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));

if (env.NODE_ENV !== "test") {
  app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));
}

/*
 * Se instala antes del router. El listener "finish" se ejecuta después de que
 * authenticate haya agregado req.auth, por lo que las mutaciones quedan
 * trazadas sin almacenar cuerpos sensibles de las solicitudes.
 */
app.use(auditRequest);

app.get("/", (_req, res) => {
  res.status(200).json({
    ok: true,
    service: "Sistema de Farmacia Privada Comercial",
    api: "/api",
    health: "/api/health",
  });
});

app.use("/api", apiRouter);

app.use(notFound);
app.use(errorHandler);
