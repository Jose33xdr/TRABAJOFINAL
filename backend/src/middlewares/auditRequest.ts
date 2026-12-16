import type { NextFunction, Request, Response } from "express";
import type { AuditAction } from "../../generated/prisma/client.js";
import { prisma } from "../config/prisma.js";

type AuditContext = {
  startedAt: number;
  method: string;
  path: string;
  module: string;
  entity: string;
  entityId: string | null;
  userId: string | null;
  role: string | null;
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const resolveAuditAction = (
  method: string,
  path: string,
  statusCode: number,
): AuditAction => {
  const upperMethod = method.toUpperCase();
  const lowerPath = path.toLowerCase();

  if (lowerPath.endsWith("/auth/login")) {
    return statusCode >= 400 ? "LOGIN_FAILED" : "LOGIN";
  }

  if (lowerPath.endsWith("/auth/logout")) {
    return "LOGOUT";
  }

  if (/\/cancel(\/|$)/i.test(lowerPath)) {
    return "CANCEL";
  }

  if (/\.(xlsx|pdf|csv)$/i.test(lowerPath) || /\/export(\/|$)/i.test(lowerPath)) {
    return "EXPORT";
  }

  if (/\/print(\/|$)/i.test(lowerPath)) {
    return "PRINT";
  }

  if (/\/(approve|resolve)(\/|$)/i.test(lowerPath)) {
    return "APPROVE";
  }

  switch (upperMethod) {
    case "POST":
      return "CREATE";
    case "PUT":
    case "PATCH":
      return "UPDATE";
    case "DELETE":
      return "DELETE";
    case "GET":
      return "READ";
    default:
      return "OTHER";
  }
};

const extractEntityIdFromPayload = (payload: unknown): {
  entityId: string | null;
  userId: string | null;
  role: string | null;
} => {
  if (!payload || typeof payload !== "object") {
    return { entityId: null, userId: null, role: null };
  }
  const record = payload as Record<string, unknown>;
  const directUser =
    record.user && typeof record.user === "object"
      ? (record.user as Record<string, unknown>)
      : null;
  const userId =
    directUser && typeof directUser.id === "string" ? directUser.id : null;
  const role =
    directUser && typeof directUser.role === "string"
      ? directUser.role
      : null;

  if (typeof record.id === "string") {
    return { entityId: record.id, userId, role };
  }

  for (const key of Object.keys(record)) {
    if (key === "ok" || key === "meta") continue;
    const val = record[key];
    if (val && typeof val === "object" && !Array.isArray(val)) {
      const nested = val as Record<string, unknown>;
      if (typeof nested.id === "string") {
        return { entityId: nested.id, userId, role };
      }
    }
  }

  return { entityId: null, userId, role };
};

const generateAuditDescription = (
  auditContext: AuditContext,
  statusCode: number,
  req: Request,
  userRole: string | null,
  username: string | null,
): string => {
  const p = auditContext.path.toLowerCase();
  const m = auditContext.method.toUpperCase();
  const isSuccess = statusCode < 400;

  if (p.endsWith("/auth/login")) {
    return isSuccess
      ? `Inicio de sesión exitoso (Usuario: ${username ?? "desconocido"}, Rol: ${userRole ?? "N/A"})`
      : `Intento fallido de inicio de sesión (Usuario intentado: ${username ?? "desconocido"})`;
  }

  if (p.endsWith("/auth/logout")) {
    return `Cierre de sesión de usuario (Rol: ${userRole ?? "N/A"})`;
  }

  if (p.includes("/sales/checkout")) {
    const docType = req.body?.taxDocumentType === "INVOICE" ? "Factura" : "Boleta";
    const code = req.body?.code ? ` (${req.body.code})` : "";
    return isSuccess
      ? `Emisión de ${docType}${code}`
      : `Fallo en emisión de venta${code}`;
  }

  if (p.includes("/sales") && p.includes("/cancel")) {
    return `Anulación de venta (ID: ${auditContext.entityId ?? "N/A"})`;
  }

  if (p.includes("/inventory/adjustments") && m === "POST") {
    const delta = req.body?.quantityDelta;
    const reason = req.body?.reason ? ` - Motivo: ${req.body.reason}` : "";
    return `Ajuste de inventario (${delta ? (Number(delta) > 0 ? `+${delta}` : delta) : "0"} unidades)${reason}`;
  }

  if (p.includes("/inventory/transfers") && m === "POST") {
    const qty = req.body?.quantity;
    return `Transferencia de stock (${qty ?? 0} unidades)`;
  }

  if (p.endsWith("/products") && m === "POST") {
    const name = req.body?.name ?? "producto";
    const sku = req.body?.sku ? ` [${req.body.sku}]` : "";
    return `Creación de producto: ${name}${sku}`;
  }

  if (p.includes("/products") && (m === "PUT" || m === "PATCH")) {
    const name = req.body?.name ? `: ${req.body.name}` : "";
    return `Actualización de producto${name}`;
  }

  if (p.includes("/products") && m === "DELETE") {
    return `Eliminación/desactivación de producto`;
  }

  if (p.includes("/purchases") && p.includes("/receipts") && m === "POST") {
    return `Recepción de orden de compra`;
  }

  if (p.endsWith("/purchases") && m === "POST") {
    return `Creación de orden de compra`;
  }

  if (p.includes("/cash/sessions/open") && m === "POST") {
    return `Apertura de sesión de caja`;
  }

  if (p.includes("/cash/sessions") && p.includes("/close") && m === "POST") {
    return `Cierre y arqueo de sesión de caja`;
  }

  if (/\.(xlsx|pdf|csv)$/i.test(auditContext.path) || p.includes("/export")) {
    return `Exportación de reporte (${auditContext.entity})`;
  }

  return `${auditContext.method} ${auditContext.path} -> ${statusCode}`;
};

export const auditRequest = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const rawUrl = req.originalUrl || req.url || "/";
  const path = (rawUrl.split("?")[0] ?? rawUrl) || "/";
  const segments = path.split("/").filter(Boolean);
  const apiOffset = segments[0] === "api" ? 1 : 0;
  const moduleName = segments[apiOffset] ?? "api";

  const urlEntityId =
    segments.slice(apiOffset + 1).find((seg) => UUID_REGEX.test(seg)) ?? null;

  const nonUuidSegments = segments
    .slice(apiOffset)
    .filter((seg) => !UUID_REGEX.test(seg));
  const entityName = nonUuidSegments.join("/") || moduleName;

  const auditContext: AuditContext = {
    startedAt: Date.now(),
    method: req.method.toUpperCase(),
    path,
    module: moduleName.slice(0, 100),
    entity: entityName.slice(0, 100),
    entityId: urlEntityId ? urlEntityId.slice(0, 100) : null,
    userId: null,
    role: null,
  };

  res.locals.auditContext = auditContext;

  const originalJson = res.json.bind(res);
  res.json = ((body?: unknown) => {
    const extracted = extractEntityIdFromPayload(body);
    if (!auditContext.entityId && extracted.entityId) {
      auditContext.entityId = extracted.entityId.slice(0, 100);
    }
    if (!auditContext.userId && extracted.userId) {
      auditContext.userId = extracted.userId;
    }
    if (!auditContext.role && extracted.role) {
      auditContext.role = extracted.role;
    }
    return originalJson(body);
  }) as Response["json"];

  res.on("finish", () => {
    const isPrescriptionDocumentRead =
      auditContext.method === "GET" &&
      auditContext.path.toLowerCase().includes("/prescription-document");
    const isExportGet =
      auditContext.method === "GET" &&
      (/\.(xlsx|pdf|csv)$/i.test(auditContext.path) ||
        /\/export(\/|$)/i.test(auditContext.path));

    if (
      (auditContext.method === "GET" &&
        !isExportGet &&
        !isPrescriptionDocumentRead) ||
      auditContext.method === "HEAD" ||
      auditContext.method === "OPTIONS"
    ) {
      return;
    }

    const paramId =
      typeof req.params?.id === "string"
        ? req.params.id
        : typeof req.params?.saleId === "string"
          ? req.params.saleId
          : typeof req.params?.planId === "string"
            ? req.params.planId
            : typeof req.params?.benefitId === "string"
              ? req.params.benefitId
              : null;

    const finalEntityId =
      (paramId ?? auditContext.entityId)?.slice(0, 100) ?? null;

    const responseActor = res.locals.auditActor as
      | { userId?: unknown; role?: unknown }
      | undefined;
    const userIdFromResponse =
      typeof responseActor?.userId === "string"
        ? responseActor.userId
        : auditContext.userId;
    const roleFromResponse =
      typeof responseActor?.role === "string"
        ? responseActor.role
        : auditContext.role;
    const action = resolveAuditAction(
      auditContext.method,
      auditContext.path,
      res.statusCode,
    );

    void (async () => {
      let identifiedUser: { id: string; role: { code: string } } | null = null;
      const loginAttempt = auditContext.path.toLowerCase().endsWith("/auth/login");
      const attemptedUsername =
        loginAttempt &&
        req.body &&
        typeof req.body.username === "string"
          ? req.body.username
          : null;

      if (!req.auth?.sub && !userIdFromResponse && attemptedUsername) {
        identifiedUser = await prisma.user.findUnique({
          where: { username: attemptedUsername },
          select: { id: true, role: { select: { code: true } } },
        });
      }

      const activeRole =
        req.auth?.role ??
        roleFromResponse ??
        identifiedUser?.role.code ??
        null;
      const activeUsername =
        req.auth?.username ??
        attemptedUsername ??
        null;

      const description = generateAuditDescription(
        auditContext,
        res.statusCode,
        req,
        activeRole,
        activeUsername,
      );

      await prisma.auditLog.create({
        data: {
          userId: req.auth?.sub ?? userIdFromResponse ?? identifiedUser?.id ?? null,
          action,
          module: auditContext.module,
          entity: auditContext.entity,
          entityId: finalEntityId,
          description,
          metadata: {
            method: auditContext.method,
            path: auditContext.path,
            statusCode: res.statusCode,
            durationMs: Date.now() - auditContext.startedAt,
            success: res.statusCode < 400,
            role: activeRole,
            ...(activeUsername ? { username: activeUsername } : {}),
          },
          ipAddress: req.ip?.slice(0, 64) ?? null,
          userAgent: req.get("user-agent")?.slice(0, 500) ?? null,
        },
      });
    })().catch((error) => {
      console.error("No se pudo registrar auditoría:", error);
    });
  });

  next();
};
