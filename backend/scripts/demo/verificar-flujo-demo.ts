/**
 * Verificador end-to-end para una base DEMO aislada.
 *
 * Requisitos:
 *  - API demo escuchando en DEMO_API_URL (por defecto http://127.0.0.1:3100/api).
 *  - Variables DEMO_ADMIN_PASSWORD y DEMO_STAFF_PASSWORD.
 *  - Ejecutar con `npx tsx scripts/demo/verificar-flujo-demo.ts` desde backend/.
 *
 * No usar contra la base compartida. El script crea productos, compras, lotes,
 * ventas y fixtures de vencimiento; todo queda en la base DEMO indicada por
 * DATABASE_URL.
 */
import crypto from "node:crypto";
import { prisma } from "../../src/config/prisma.js";
import { processExpiredBatches } from "../../src/services/expiration.service.js";

const API = (process.env.DEMO_API_URL ?? "http://127.0.0.1:3100/api").replace(/\/$/, "");
const ADMIN_USER = process.env.DEMO_ADMIN_USER ?? "admin";
const ADMIN_PASSWORD = process.env.DEMO_ADMIN_PASSWORD;
const STAFF_PASSWORD = process.env.DEMO_STAFF_PASSWORD;
const STAMP = `${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;

if (!ADMIN_PASSWORD || !STAFF_PASSWORD) {
  console.error("Define DEMO_ADMIN_PASSWORD y DEMO_STAFF_PASSWORD.");
  process.exit(2);
}

const databaseUrl = process.env.DATABASE_URL ?? "";

// Barrera de seguridad: este verificador crea y modifica datos. Solo debe
// ejecutarse contra una base cuyo nombre identifique un entorno DEMO.
if (!/demo/i.test(databaseUrl)) {
  console.error(
    "DATABASE_URL no parece una base DEMO. Este script no debe ejecutarse contra la base compartida.",
  );
  process.exit(2);
}

let passed = 0;
let failed = 0;

const check = (condition: unknown, label: string, detail?: unknown) => {
  if (condition) {
    passed += 1;
    console.log(`PASS  ${label}`);
    return;
  }
  failed += 1;
  console.error(`FAIL  ${label}`, detail ?? "");
};

const fail = (label: string, detail?: unknown): never => {
  failed += 1;
  console.error(`FAIL  ${label}`, detail ?? "");
  throw new Error(label);
};

type ApiResult<T = any> = {
  status: number;
  data: T;
  headers: Headers;
  buffer: Buffer;
};

async function api<T = any>(
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
    raw?: boolean;
  } = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";

  const response = await fetch(`${API}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  const buffer = Buffer.from(await response.arrayBuffer());
  let data: any = null;
  if (!options.raw) {
    try {
      data = JSON.parse(buffer.toString("utf8"));
    } catch {
      data = null;
    }
  }

  return { status: response.status, data, headers: response.headers, buffer };
}

const login = async (username: string, password: string) => {
  const result = await api("/auth/login", {
    method: "POST",
    body: { username, password },
  });
  if (result.status !== 200 || !result.data?.accessToken) {
    fail(`login ${username}`, result.data ?? result.status);
  }
  return result.data.accessToken as string;
};

const addDays = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString();
};

async function main() {
  console.log(`API demo: ${API}`);
  console.log(`Base demo: ${process.env.DATABASE_URL?.replace(/:\/\/[^@]+@/, "://***@")}`);

  // 1. Salud y login
  const health = await api("/health");
  check(health.status === 200 && health.data?.ok === true, "health responde 200/ok");
  check(health.data?.database?.connected === true, "health confirma PostgreSQL conectado");

  const adminToken = await login(ADMIN_USER, ADMIN_PASSWORD!);
  check(Boolean(adminToken), "login administrador");

  // 2. Catálogo, proveedor y ubicaciones
  const productResponse = await api("/products", {
    method: "POST",
    token: adminToken,
    body: {
      name: `DEMO E2E ${STAMP}`,
      productType: "MEDICINE",
      prescriptionType: "NONE",
      salePrice: 2500,
      purchasePrice: 1000,
      minimumStock: 2,
    },
  });
  const product = productResponse.data?.product;
  check(productResponse.status === 201 && Boolean(product?.id), "producto creado con SKU generado");
  check(Boolean(product?.sku?.startsWith("MED-")), "SKU automático del backend", product?.sku);

  const suppliers = await api("/suppliers?limit=100", { token: adminToken });
  const supplier = suppliers.data?.items?.find((item: any) => item.isActive);
  check(suppliers.status === 200 && Boolean(supplier?.id), "proveedor DEMO disponible");

  const locations = await api("/inventory/locations", { token: adminToken });
  const warehouse = locations.data?.locations?.find((item: any) => item.code === "BOD-PRINCIPAL");
  const display = locations.data?.locations?.find((item: any) => item.code === "VITRINA");
  check(Boolean(warehouse?.id && display?.id), "ubicaciones Bodega Principal y Vitrina");

  const createReceivedOrder = async (suffix: string, batchNumber: string, quantity: number, days: number) => {
    const orderResponse = await api("/purchases", {
      method: "POST",
      token: adminToken,
      body: {
        code: `E2E-OC-${suffix}`,
        supplierId: supplier.id,
        taxRate: 19,
        details: [{ productId: product.id, quantityOrdered: quantity, unitCost: 1000 }],
      },
    });
    const order = orderResponse.data?.order;
    check(orderResponse.status === 201 && Boolean(order?.id), `orden de compra ${suffix}`);

    const sent = await api(`/purchases/${order.id}/status`, {
      method: "PATCH",
      token: adminToken,
      body: { status: "SENT" },
    });
    check(sent.status === 200, `orden ${suffix} enviada`);

    const receipt = await api(`/purchases/${order.id}/receive`, {
      method: "POST",
      token: adminToken,
      body: {
        code: `E2E-REC-${suffix}`,
        items: [
          {
            productId: product.id,
            batchNumber,
            expirationDate: addDays(days),
            quantity,
            purchasePrice: 1000,
            locationId: warehouse.id,
          },
        ],
      },
    });
    check(
      receipt.status === 201 && receipt.data?.receipt?.purchaseOrder?.status === "RECEIVED",
      `recepción ${suffix} deja la orden RECEIVED`,
      receipt.data?.error,
    );
    return receipt.data?.receipt;
  };

  // 3. Compras/recepción: dos lotes con vencimientos distintos para probar FEFO
  const lotEarly = `E2E-LOTE-${STAMP}-A`;
  const lotLater = `E2E-LOTE-${STAMP}-B`;
  await createReceivedOrder(`${STAMP}-A`, lotEarly, 10, 60);
  await createReceivedOrder(`${STAMP}-B`, lotLater, 5, 120);

  // 4. Transferencia bodega -> vitrina (mismo lote temprano)
  const earlyBatch = await prisma.batch.findUniqueOrThrow({
    where: { productId_batchNumber: { productId: product.id, batchNumber: lotEarly } },
  });
  const transfer = await api("/inventory/transfers", {
    method: "POST",
    token: adminToken,
    body: {
      batchId: earlyBatch.id,
      originLocationId: warehouse.id,
      destinationLocationId: display.id,
      quantity: 4,
      reason: "E2E traslado a vitrina",
    },
  });
  check(transfer.status === 201, "transferencia bodega → vitrina", transfer.data?.error);

  const stockBefore = await api(`/inventory/stock?productId=${product.id}&limit=100`, {
    token: adminToken,
  });
  const totalBefore = stockBefore.data?.items?.reduce(
    (sum: number, item: any) => sum + Number(item.quantity),
    0,
  );
  check(stockBefore.status === 200 && totalBefore === 15, "stock total 15 tras recepciones/transferencia", totalBefore);

  // 5. POS: FEFO debe consumir primero el lote A y luego el B
  const registerResponse = await api("/cash/registers", {
    method: "POST",
    token: adminToken,
    body: { code: `E2E-CAJA-${STAMP}`, name: `Caja E2E ${STAMP}`, isActive: true },
  });
  const register = registerResponse.data?.register;
  check(registerResponse.status === 201 && Boolean(register?.id), "caja DEMO creada");

  // El script es reejecutable: reutiliza una sesión abierta del mismo usuario
  // en lugar de fallar por la regla "una sesión abierta por usuario".
  const adminUser = await prisma.user.findUniqueOrThrow({
    where: { username: ADMIN_USER },
  });
  const existingAdminSession = await prisma.cashSession.findFirst({
    where: { openedById: adminUser.id, status: "OPEN" },
  });
  const session =
    existingAdminSession ??
    (
      await api("/cash/sessions/open", {
        method: "POST",
        token: adminToken,
        body: { cashRegisterId: register.id, openingAmount: 10000, notes: "Sesión E2E" },
      })
    ).data?.session;
  check(
    Boolean(session?.id),
    existingAdminSession
      ? "reutiliza sesión de caja abierta del administrador"
      : "sesión de caja abierta",
  );

  const saleCode = `E2E-VTA-${STAMP}`;
  const saleResponse = await api("/sales/checkout", {
    method: "POST",
    token: adminToken,
    body: {
      code: saleCode,
      cashSessionId: session.id,
      taxRate: 19,
      taxDocumentType: "RECEIPT",
      items: [
        {
          productId: product.id,
          quantity: 12,
          discountAmount: 100,
          saleCondition: "NONE",
          locationId: null,
        },
      ],
      payments: [{ method: "CASH", amount: 12 * 2500 - 100 }],
    },
  });
  const sale = saleResponse.data?.sale;
  check(saleResponse.status === 201 && sale?.status === "COMPLETED", "venta POS completada", saleResponse.data?.error);
  check(sale?.items?.[0]?.batchAllocations?.length === 2, "venta asignada a dos lotes por FEFO", sale?.items?.[0]?.batchAllocations);
  const allocationA = sale?.items?.[0]?.batchAllocations?.find((row: any) => row.batch?.batchNumber === lotEarly);
  const allocationB = sale?.items?.[0]?.batchAllocations?.find((row: any) => row.batch?.batchNumber === lotLater);
  check(Number(allocationA?.quantity) === 10, "FEFO consume 10 unidades del lote más próximo", allocationA?.quantity);
  check(Number(allocationB?.quantity) === 2, "FEFO usa 2 unidades del lote posterior", allocationB?.quantity);

  const movements = await prisma.inventoryMovement.findMany({
    where: { referenceType: "SALE", referenceId: sale.id },
    orderBy: { occurredAt: "asc" },
  });
  check(movements.length === 3, "movimientos de salida por lote/ubicación (3)", movements.length);
  check(
    movements.some((row) => row.originLocationId === display.id) &&
      movements.some((row) => row.originLocationId === warehouse.id),
    "la venta consume vitrina y bodega",
  );

  const stockAfterSale = await api(`/inventory/stock?productId=${product.id}&limit=100`, {
    token: adminToken,
  });
  const totalAfterSale = stockAfterSale.data?.items?.reduce(
    (sum: number, item: any) => sum + Number(item.quantity),
    0,
  );
  check(totalAfterSale === 3, "stock restante 3 (5 del lote B menos 2 vendidas)", totalAfterSale);

  // 6. Comprobante interno y auditoría
  check(Boolean(sale?.taxDocument), "comprobante interno asociado a la venta");
  await new Promise((resolve) => setTimeout(resolve, 700));
  const audit = await api("/reports/audit?module=sales&action=CREATE&limit=100", {
    token: adminToken,
  });
  const auditEntry = audit.data?.items?.find((item: any) => item.entityId === sale.id);
  check(Boolean(auditEntry), "auditoría registra la venta", auditEntry?.description);

  // 7. Exportaciones PDF/Excel
  const salesPdf = await api("/reports/sales.pdf?range=today", {
    token: adminToken,
    raw: true,
  });
  check(
    salesPdf.status === 200 &&
      salesPdf.headers.get("content-type")?.includes("application/pdf") &&
      salesPdf.buffer.subarray(0, 4).toString() === "%PDF",
    "PDF de ventas válido",
  );

  const excelEndpoints = [
    "/reports/sales.xlsx?range=today",
    "/reports/inventory.xlsx?range=today",
    "/reports/purchases.xlsx?range=today",
    "/reports/cash.xlsx?range=today",
    "/reports/controlled.xlsx?range=today",
    "/reports/expirations.xlsx?range=today",
  ];
  for (const endpoint of excelEndpoints) {
    const result = await api(endpoint, { token: adminToken, raw: true });
    check(
      result.status === 200 &&
        result.headers.get("content-type")?.includes("spreadsheetml") &&
        result.buffer.subarray(0, 2).toString() === "PK",
      `exportación ${endpoint.split("?")[0]}`,
      result.status,
    );
  }

  // 8. Rol AUDITOR: lectura sí, mutación no
  const auditorToken = await login("auditor", STAFF_PASSWORD);
  const auditorRead = await api("/inventory/stock?limit=5", { token: auditorToken });
  check(auditorRead.status === 200, "AUDITOR puede consultar inventario");
  const auditorWrite = await api("/products", {
    method: "POST",
    token: auditorToken,
    body: { name: "No permitido", prescriptionType: "NONE", salePrice: 1 },
  });
  check(
    auditorWrite.status === 403 &&
      String(auditorWrite.data?.error?.message ?? "").includes("solo lectura"),
    "AUDITOR bloqueado en backend al crear",
    auditorWrite.data?.error,
  );

  // 9. Receta retenida: autorización interna + registro de controlados
  const retainedProductResponse = await api("/products", {
    method: "POST",
    token: adminToken,
    body: {
      name: `DEMO E2E CONTROLADO ${STAMP}`,
      productType: "MEDICINE",
      prescriptionType: "RETAINED",
      salePrice: 4000,
      purchasePrice: 2000,
      minimumStock: 1,
    },
  });
  const retainedProduct = retainedProductResponse.data?.product;
  check(retainedProductResponse.status === 201, "producto con receta retenida creado");

  const retainedOrder = await api("/purchases", {
    method: "POST",
    token: adminToken,
    body: {
      code: `E2E-OC-CTRL-${STAMP}`,
      supplierId: supplier.id,
      taxRate: 19,
      details: [{ productId: retainedProduct.id, quantityOrdered: 5, unitCost: 2000 }],
    },
  });
  const retainedOrderId = retainedOrder.data?.order?.id;
  await api(`/purchases/${retainedOrderId}/status`, {
    method: "PATCH",
    token: adminToken,
    body: { status: "SENT" },
  });
  const retainedReceipt = await api(`/purchases/${retainedOrderId}/receive`, {
    method: "POST",
    token: adminToken,
    body: {
      code: `E2E-REC-CTRL-${STAMP}`,
      items: [
        {
          productId: retainedProduct.id,
          batchNumber: `E2E-CTRL-${STAMP}`,
          expirationDate: addDays(90),
          quantity: 5,
          purchasePrice: 2000,
          locationId: warehouse.id,
        },
      ],
    },
  });
  check(retainedReceipt.status === 201, "recepción de producto controlado");

  const qfRegister = await api("/cash/registers", {
    method: "POST",
    token: adminToken,
    body: { code: `E2E-CAJA-QF-${STAMP}`, name: `Caja QF ${STAMP}`, isActive: true },
  });
  const quimicoToken = await login("quimico", STAFF_PASSWORD);
  const quimicoUser = await prisma.user.findUniqueOrThrow({
    where: { username: "quimico" },
  });
  const existingQuimicoSession = await prisma.cashSession.findFirst({
    where: { openedById: quimicoUser.id, status: "OPEN" },
  });
  const qfSession =
    existingQuimicoSession ??
    (
      await api("/cash/sessions/open", {
        method: "POST",
        token: quimicoToken,
        body: { cashRegisterId: qfRegister.data?.register?.id, openingAmount: 5000 },
      })
    ).data?.session;
  check(
    Boolean(qfSession?.id),
    existingQuimicoSession
      ? "reutiliza sesión de caja abierta del Químico Farmacéutico"
      : "sesión de caja del Químico Farmacéutico",
  );

  const retainedSale = await api("/sales/checkout", {
    method: "POST",
    token: quimicoToken,
    body: {
      code: `E2E-VTA-CTRL-${STAMP}`,
      cashSessionId: qfSession?.id,
      taxRate: 19,
      taxDocumentType: "RECEIPT",
      validator: { password: STAFF_PASSWORD },
      items: [
        {
          productId: retainedProduct.id,
          quantity: 1,
          discountAmount: 0,
          saleCondition: "RETAINED",
        },
      ],
      payments: [{ method: "CASH", amount: 4000 }],
    },
  });
  const retainedSaleData = retainedSale.data?.sale;
  check(
    retainedSale.status === 201 &&
      retainedSaleData?.validatedBy?.username === "quimico" &&
      retainedSaleData?.hasRetainedItems === true,
    "venta con receta retenida autorizada por QF",
    retainedSale.data?.error,
  );

  const controlled = await prisma.controlledDrugRecord.findFirst({
    where: {
      productId: retainedProduct.id,
      saleId: retainedSaleData?.id,
      movementType: "DISPENSATION",
    },
  });
  check(Boolean(controlled), "registro interno de dispensación de controlados generado");

  // 10. Inmutabilidad en base de datos
  let auditMutationBlocked = false;
  try {
    await prisma.auditLog.update({
      where: { id: auditEntry!.id },
      data: { description: "mutación no permitida" },
    });
  } catch {
    auditMutationBlocked = true;
  }
  check(auditMutationBlocked, "trigger append-only bloquea UPDATE de auditoría");

  let controlledMutationBlocked = false;
  try {
    await prisma.controlledDrugRecord.update({
      where: { id: controlled!.id },
      data: { quantity: 999 },
    });
  } catch {
    controlledMutationBlocked = true;
  }
  check(controlledMutationBlocked, "trigger append-only bloquea UPDATE de controlados");

  // 11. Vencimiento: alerta amarilla, baja roja y venta rechazada
  const expiringProduct = await api("/products", {
    method: "POST",
    token: adminToken,
    body: {
      name: `DEMO E2E POR VENCER ${STAMP}`,
      productType: "MEDICINE",
      prescriptionType: "NONE",
      salePrice: 1500,
      purchasePrice: 800,
    },
  });
  const expiringOrder = await api("/purchases", {
    method: "POST",
    token: adminToken,
    body: {
      code: `E2E-OC-EXP-${STAMP}`,
      supplierId: supplier.id,
      taxRate: 19,
      details: [{ productId: expiringProduct.data?.product?.id, quantityOrdered: 3, unitCost: 800 }],
    },
  });
  const expiringOrderId = expiringOrder.data?.order?.id;
  await api(`/purchases/${expiringOrderId}/status`, {
    method: "PATCH",
    token: adminToken,
    body: { status: "SENT" },
  });
  const expiringBatchNumber = `E2E-PORVEN-${STAMP}`;
  const expiringReceipt = await api(`/purchases/${expiringOrderId}/receive`, {
    method: "POST",
    token: adminToken,
    body: {
      code: `E2E-REC-EXP-${STAMP}`,
      items: [
        {
          productId: expiringProduct.data?.product?.id,
          batchNumber: expiringBatchNumber,
          expirationDate: addDays(20),
          quantity: 3,
          purchasePrice: 800,
          locationId: warehouse.id,
        },
      ],
    },
  });
  check(expiringReceipt.status === 201, "lote con vencimiento a 20 días recibido");

  const scan = await api("/inventory/alerts/scan", {
    method: "POST",
    token: adminToken,
    body: { expiringDays: 30 },
  });
  check(scan.status === 200, "escaneo de alertas ejecutado");
  const alerts = await api("/inventory/alerts?type=EXPIRING_SOON", { token: adminToken });
  const yellowAlert = alerts.data?.alerts?.find(
    (alert: any) => alert.batch?.batchNumber === expiringBatchNumber,
  );
  check(Boolean(yellowAlert), "alerta amarilla para lote dentro de 30 días", yellowAlert?.message);

  // Fixture directo para simular un lote ya vencido (la API rechaza recibirlo vencido).
  const category = await prisma.category.findFirstOrThrow();
  const expiredProduct = await prisma.product.create({
    data: {
      sku: `E2E-EXP-${STAMP}`,
      name: `DEMO E2E VENCIDO ${STAMP}`,
      productType: "MEDICINE",
      prescriptionType: "NONE",
      salePrice: 2000,
      purchasePrice: 900,
      categoryId: category.id,
    },
  });
  const expiredBatch = await prisma.batch.create({
    data: {
      productId: expiredProduct.id,
      batchNumber: `E2E-VENCIDO-${STAMP}`,
      expirationDate: new Date(Date.now() - 2 * 86400000),
      initialQuantity: 7,
      purchasePrice: 900,
    },
  });
  await prisma.inventoryStock.create({
    data: { batchId: expiredBatch.id, locationId: warehouse.id, quantity: 7 },
  });

  await processExpiredBatches(true);
  const expiredAfter = await prisma.batch.findUniqueOrThrow({
    where: { id: expiredBatch.id },
    include: { stocks: true },
  });
  check(expiredAfter.isBlocked === true, "lote vencido queda bloqueado");
  check(
    expiredAfter.stocks.every((row) => Number(row.quantity) === 0 && Number(row.reservedQuantity) === 0),
    "lote vencido queda con cantidades y reservas en cero",
  );
  const expiredMovement = await prisma.inventoryMovement.findFirst({
    where: { batchId: expiredBatch.id, type: "EXPIRED" },
  });
  check(Boolean(expiredMovement), "movimiento EXPIRED registrado");
  const expiredAlert = await prisma.alert.findFirst({
    where: { batchId: expiredBatch.id, type: "EXPIRED" },
  });
  check(Boolean(expiredAlert), "alerta roja de vencimiento registrada");
  const expiredAudit = await prisma.auditLog.findFirst({
    where: { entityId: expiredBatch.id, action: "UPDATE" },
    orderBy: { createdAt: "desc" },
  });
  check(Boolean(expiredAudit), "auditoría de baja por vencimiento registrada");

  const expiredStock = await api(`/inventory/stock?productId=${expiredProduct.id}`, {
    token: adminToken,
  });
  check(expiredStock.data?.items?.length === 0, "inventario no muestra stock vendible del lote vencido");

  const expiredCheckout = await api("/sales/checkout", {
    method: "POST",
    token: adminToken,
    body: {
      code: `E2E-VTA-VENCIDA-${STAMP}`,
      cashSessionId: session.id,
      taxRate: 19,
      taxDocumentType: "RECEIPT",
      items: [
        {
          productId: expiredProduct.id,
          quantity: 1,
          discountAmount: 0,
          saleCondition: "NONE",
        },
      ],
      payments: [{ method: "CASH", amount: 2000 }],
    },
  });
  check(
    expiredCheckout.status === 409 &&
      String(expiredCheckout.data?.error?.message ?? "").includes("Stock disponible insuficiente"),
    "venta de producto vencido rechazada",
    expiredCheckout.data?.error,
  );

  // 12. Anulación con movimientos compensatorios
  const cancel = await api(`/sales/${sale.id}/cancel`, {
    method: "POST",
    token: adminToken,
    body: { reason: "Anulación E2E en base aislada" },
  });
  check(cancel.status === 200 && cancel.data?.sale?.status === "CANCELLED", "anulación de venta", cancel.data?.error);
  const stockAfterCancel = await api(`/inventory/stock?productId=${product.id}&limit=100`, {
    token: adminToken,
  });
  const totalAfterCancel = stockAfterCancel.data?.items?.reduce(
    (sum: number, item: any) => sum + Number(item.quantity),
    0,
  );
  check(totalAfterCancel === 15, "anulación repone stock con movimientos compensatorios", totalAfterCancel);
  const returnMovements = await prisma.inventoryMovement.count({
    where: { referenceType: "SALE_CANCELLATION", referenceId: sale.id },
  });
  check(returnMovements === 3, "tres movimientos de devolución por anulación", returnMovements);

  // 13. Anulación después del vencimiento: no debe reponer stock vendible
  //     en un lote que ya fue bloqueado y dado de baja.
  const lateProductResponse = await api("/products", {
    method: "POST",
    token: adminToken,
    body: {
      name: `DEMO E2E ANULACION VENCIDA ${STAMP}`,
      productType: "MEDICINE",
      prescriptionType: "NONE",
      salePrice: 3000,
      purchasePrice: 1500,
    },
  });
  const lateProduct = lateProductResponse.data?.product;
  check(lateProductResponse.status === 201, "producto para anulación vencida creado");

  const lateOrder = await api("/purchases", {
    method: "POST",
    token: adminToken,
    body: {
      code: `E2E-OC-LATE-${STAMP}`,
      supplierId: supplier.id,
      taxRate: 19,
      details: [{ productId: lateProduct.id, quantityOrdered: 2, unitCost: 1500 }],
    },
  });
  const lateOrderId = lateOrder.data?.order?.id;
  await api(`/purchases/${lateOrderId}/status`, {
    method: "PATCH",
    token: adminToken,
    body: { status: "SENT" },
  });
  const lateBatchNumber = `E2E-LATE-${STAMP}`;
  const lateReceipt = await api(`/purchases/${lateOrderId}/receive`, {
    method: "POST",
    token: adminToken,
    body: {
      code: `E2E-REC-LATE-${STAMP}`,
      items: [
        {
          productId: lateProduct.id,
          batchNumber: lateBatchNumber,
          expirationDate: addDays(45),
          quantity: 2,
          purchasePrice: 1500,
          locationId: warehouse.id,
        },
      ],
    },
  });
  check(lateReceipt.status === 201, "lote con vencimiento a 45 días recibido");

  const lateSale = await api("/sales/checkout", {
    method: "POST",
    token: adminToken,
    body: {
      code: `E2E-VTA-LATE-${STAMP}`,
      cashSessionId: session.id,
      taxRate: 19,
      taxDocumentType: "RECEIPT",
      items: [
        {
          productId: lateProduct.id,
          quantity: 1,
          discountAmount: 0,
          saleCondition: "NONE",
          locationId: warehouse.id,
        },
      ],
      payments: [{ method: "CASH", amount: 3000 }],
    },
  });
  check(lateSale.status === 201, "venta del lote antes de vencer", lateSale.data?.error);

  const lateBatch = await prisma.batch.findUniqueOrThrow({
    where: { productId_batchNumber: { productId: lateProduct.id, batchNumber: lateBatchNumber } },
  });
  await prisma.batch.update({
    where: { id: lateBatch.id },
    data: { expirationDate: new Date(Date.now() - 86400000) },
  });
  await processExpiredBatches(true);

  const lateBatchExpired = await prisma.batch.findUniqueOrThrow({
    where: { id: lateBatch.id },
    include: { stocks: true },
  });
  check(
    lateBatchExpired.isBlocked === true &&
      lateBatchExpired.stocks.every((row) => Number(row.quantity) === 0),
    "el lote vendido, ya vencido, queda bloqueado y en cero",
  );

  const lateCancel = await api(`/sales/${lateSale.data?.sale?.id}/cancel`, {
    method: "POST",
    token: adminToken,
    body: { reason: "Anulación E2E con lote vencido" },
  });
  check(lateCancel.status === 200, "anulación de la venta vencida", lateCancel.data?.error);

  const lateBatchAfterCancel = await prisma.batch.findUniqueOrThrow({
    where: { id: lateBatch.id },
    include: { stocks: true },
  });
  check(
    lateBatchAfterCancel.stocks.every(
      (row) => Number(row.quantity) === 0 && Number(row.reservedQuantity) === 0,
    ),
    "anulación no repone stock en lote vencido/bloqueado",
    lateBatchAfterCancel.stocks.map((row) => Number(row.quantity)),
  );

  const lateStock = await api(`/inventory/stock?productId=${lateProduct.id}`, {
    token: adminToken,
  });
  check(
    lateStock.data?.items?.length === 0,
    "el producto sigue sin stock vendible tras la anulación",
    lateStock.data?.items?.length,
  );

  console.log(`\nRESULTADO: ${passed} PASS / ${failed} FAIL`);
  if (failed > 0) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error("\nERROR:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
