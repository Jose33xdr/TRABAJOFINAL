import type { Request, Response } from "express";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";

import * as service from "./reports.service.js";
import {
  auditQuerySchema,
  periodQuerySchema,
  salesReportQuerySchema,
} from "./reports.schemas.js";

const COMPANY = "Farmacia Privada Comercial";

const fmtDate = (value: Date | string) => {
  const date = value instanceof Date ? value : new Date(value);
  return `${String(date.getDate()).padStart(2, "0")}-${String(
    date.getMonth() + 1,
  ).padStart(2, "0")}-${date.getFullYear()}`;
};

const fmtDateTime = (value: Date | string) => {
  const date = value instanceof Date ? value : new Date(value);
  return `${fmtDate(date)} ${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes(),
  ).padStart(2, "0")}`;
};

const money = (value: number) =>
  `$${Math.round(value).toLocaleString("es-CL")}`;

const conditionText = (value: string | null | undefined) =>
  value === "RETAINED"
    ? "Con receta retenida"
    : value === "SIMPLE"
      ? "Con receta simple"
      : "Sin receta";

const sendWorkbook = async (
  res: Response,
  workbook: ExcelJS.Workbook,
  filename: string,
) => {
  const buffer = await workbook.xlsx.writeBuffer();

  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${filename}"`,
  );
  res.end(Buffer.from(buffer));
};

const buildSheet = (
  workbook: ExcelJS.Workbook,
  name: string,
  title: string,
  subtitle: string,
  filters: string,
  headers: { header: string; width: number }[],
) => {
  const sheet = workbook.addWorksheet(name);
  const lastColumn = headers.length;

  sheet.mergeCells(1, 1, 1, lastColumn);
  sheet.getCell(1, 1).value = `${COMPANY} - ${title}`;
  sheet.getCell(1, 1).font = { bold: true, size: 14 };

  sheet.mergeCells(2, 1, 2, lastColumn);
  sheet.getCell(2, 1).value = subtitle;
  sheet.getCell(2, 1).font = { bold: true, size: 11 };

  sheet.mergeCells(3, 1, 3, lastColumn);
  sheet.getCell(3, 1).value = filters;
  sheet.getCell(3, 1).font = { italic: true, size: 10 };

  const headerRow = sheet.getRow(5);
  headers.forEach((column, index) => {
    const cell = headerRow.getCell(index + 1);
    cell.value = column.header;
    cell.font = { bold: true };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFE5E7EB" },
    };
    sheet.getColumn(index + 1).width = column.width;
  });

  return sheet;
};

// ======================================================
// CONSULTAS JSON
// ======================================================

export const dashboard = async (_req: Request, res: Response) =>
  res.json({ ok: true, dashboard: await service.dashboard() });

export const sales = async (req: Request, res: Response) =>
  res.json({
    ok: true,
    report: await service.salesReport(salesReportQuerySchema.parse(req.query)),
  });

export const inventory = async (_req: Request, res: Response) =>
  res.json({ ok: true, report: await service.inventoryReport() });

export const purchases = async (req: Request, res: Response) =>
  res.json({
    ok: true,
    report: await service.purchasesReport(periodQuerySchema.parse(req.query)),
  });

export const cash = async (req: Request, res: Response) =>
  res.json({
    ok: true,
    report: await service.cashReport(periodQuerySchema.parse(req.query)),
  });

export const controlled = async (req: Request, res: Response) =>
  res.json({
    ok: true,
    report: await service.controlledReport(periodQuerySchema.parse(req.query)),
  });

export const expirations = async (req: Request, res: Response) =>
  res.json({
    ok: true,
    report: await service.expirationsReport(periodQuerySchema.parse(req.query)),
  });

export const audit = async (req: Request, res: Response) =>
  res.json({
    ok: true,
    ...(await service.auditLogs(auditQuerySchema.parse(req.query))),
  });

export const auditOptions = async (_req: Request, res: Response) =>
  res.json({ ok: true, ...(await service.auditOptions()) });

export const sellers = async (_req: Request, res: Response) =>
  res.json({ ok: true, ...(await service.sellerOptions()) });

// ======================================================
// EXPORTACIÓN EXCEL
// ======================================================

export const salesExcel = async (req: Request, res: Response) => {
  const report = await service.salesReport(
    salesReportQuerySchema.parse(req.query),
  );
  const workbook = new ExcelJS.Workbook();

  const sheet = buildSheet(
    workbook,
    "Ventas",
    "Reporte de ventas",
    `Rango aplicado: ${report.filters.range}`,
    `Condición: ${report.filters.conditionLabel} | Vendedor: ${report.filters.sellerName} | Documento: ${report.filters.documentTypeLabel}`,
    [
      { header: "Código", width: 20 },
      { header: "Fecha y hora", width: 18 },
      { header: "Vendedor", width: 26 },
      { header: "Documento", width: 14 },
      { header: "Condición de venta", width: 26 },
      { header: "Validador", width: 26 },
      { header: "Ítems", width: 9 },
      { header: "Descuento", width: 14 },
      { header: "Total", width: 15 },
    ],
  );

  for (const sale of report.sales) {
    const conditions = [
      ...new Set(sale.items.map((item) => conditionText(item.saleCondition))),
    ].join(" / ");

    sheet.addRow([
      sale.code,
      fmtDateTime(sale.saleDate),
      `${sale.seller.firstName} ${sale.seller.lastName}`,
      sale.taxDocument?.type === "INVOICE" ? "Factura" : "Boleta",
      conditions,
      sale.validatedBy
        ? `${sale.validatedBy.firstName} ${sale.validatedBy.lastName}`
        : "",
      sale.items.length,
      Number(sale.discountAmount),
      Number(sale.totalAmount),
    ]);
  }

  const totalRow = sheet.addRow([
    "",
    "",
    "",
    "",
    "",
    "",
    "TOTAL",
    report.summary.items,
    report.summary.discounts,
    report.summary.total,
  ]);
  totalRow.font = { bold: true };

  await sendWorkbook(
    res,
    workbook,
    `reporte-ventas-${report.filters.rangeKey}.xlsx`,
  );
};

export const inventoryExcel = async (_req: Request, res: Response) => {
  const report = await service.inventoryReport();
  const workbook = new ExcelJS.Workbook();

  const sheet = buildSheet(
    workbook,
    "Inventario",
    "Reporte de inventario",
    `Generado: ${fmtDateTime(new Date())}`,
    "Stock disponible excluye lotes vencidos, bloqueados y en cuarentena",
    [
      { header: "SKU", width: 18 },
      { header: "Producto", width: 35 },
      { header: "Categoría", width: 22 },
      { header: "Condición de venta", width: 24 },
      { header: "Stock", width: 12 },
      { header: "Mínimo", width: 12 },
      { header: "Estado", width: 15 },
    ],
  );

  for (const item of report) {
    sheet.addRow([
      item.sku,
      item.name,
      item.category,
      item.prescriptionTypeLabel,
      item.stock,
      item.minimumStock,
      item.lowStock ? "STOCK BAJO" : "OK",
    ]);
  }

  await sendWorkbook(res, workbook, "reporte-inventario.xlsx");
};

export const purchasesExcel = async (req: Request, res: Response) => {
  const report = await service.purchasesReport(
    periodQuerySchema.parse(req.query),
  );
  const workbook = new ExcelJS.Workbook();

  const sheet = buildSheet(
    workbook,
    "Compras",
    "Reporte de compras",
    `Rango aplicado: ${report.filters.range}`,
    `Órdenes: ${report.count} | Total: ${money(report.total)}`,
    [
      { header: "Código", width: 20 },
      { header: "Fecha", width: 14 },
      { header: "Proveedor", width: 32 },
      { header: "Estado", width: 18 },
      { header: "Total", width: 15 },
    ],
  );

  for (const order of report.orders) {
    sheet.addRow([
      order.code,
      fmtDate(order.orderDate),
      order.supplier.businessName,
      order.status,
      Number(order.totalAmount),
    ]);
  }

  await sendWorkbook(
    res,
    workbook,
    `reporte-compras-${report.filters.rangeKey}.xlsx`,
  );
};

export const cashExcel = async (req: Request, res: Response) => {
  const report = await service.cashReport(periodQuerySchema.parse(req.query));
  const workbook = new ExcelJS.Workbook();

  const sheet = buildSheet(
    workbook,
    "Caja",
    "Reporte de caja",
    `Rango aplicado: ${report.filters.range}`,
    `Sesiones: ${report.count}`,
    [
      { header: "Caja", width: 22 },
      { header: "Apertura", width: 18 },
      { header: "Cierre", width: 18 },
      { header: "Estado", width: 12 },
      { header: "Abierta por", width: 26 },
      { header: "Cerrada por", width: 26 },
      { header: "Ventas", width: 10 },
      { header: "Monto inicial", width: 15 },
      { header: "Esperado", width: 15 },
      { header: "Contado", width: 15 },
      { header: "Diferencia", width: 15 },
    ],
  );

  for (const session of report.sessions) {
    sheet.addRow([
      session.cashRegister.name,
      fmtDateTime(session.openedAt),
      session.closedAt ? fmtDateTime(session.closedAt) : "",
      session.status,
      `${session.openedBy.firstName} ${session.openedBy.lastName}`,
      session.closedBy
        ? `${session.closedBy.firstName} ${session.closedBy.lastName}`
        : "",
      session._count.sales,
      Number(session.openingAmount),
      session.expectedAmount === null ? "" : Number(session.expectedAmount),
      session.countedAmount === null ? "" : Number(session.countedAmount),
      session.differenceAmount === null ? "" : Number(session.differenceAmount),
    ]);
  }

  await sendWorkbook(
    res,
    workbook,
    `reporte-caja-${report.filters.rangeKey}.xlsx`,
  );
};

export const controlledExcel = async (req: Request, res: Response) => {
  const report = await service.controlledReport(
    periodQuerySchema.parse(req.query),
  );
  const workbook = new ExcelJS.Workbook();

  const sheet = buildSheet(
    workbook,
    "Libro ISP",
    "Libro interno de productos controlados (formato ISP)",
    `Rango aplicado: ${report.filters.range}`,
    `Movimientos: ${report.count} | Solo lectura | Libro interno ampliado (no sustituye al Libro oficial ISP)`,
    [
      { header: "Folio ISP", width: 14 },
      { header: "Fecha y hora", width: 18 },
      { header: "Movimiento", width: 18 },
      { header: "Producto", width: 30 },
      { header: "Categoría", width: 15 },
      { header: "Lote", width: 14 },
      { header: "Saldo ant.", width: 12 },
      { header: "Entrada", width: 10 },
      { header: "Salida", width: 10 },
      { header: "Saldo rest.", width: 12 },
      { header: "Receta / Folio", width: 18 },
      { header: "Formato", width: 12 },
      { header: "Quien retira / Paciente", width: 24 },
      { header: "RUT retira", width: 14 },
      { header: "Prescriptor", width: 24 },
      { header: "RUT prescriptor", width: 15 },
      { header: "Validador QF/Admin", width: 22 },
    ],
  );

  for (const record of report.records) {
    sheet.addRow([
      record.folioCode ?? record.recordNumber,
      fmtDateTime(record.occurredAt),
      record.movementType,
      record.product.name,
      record.product.controlledCategory ?? "NONE",
      record.batch?.batchNumber ?? "",
      record.previousBalance,
      record.entryQuantity,
      record.exitQuantity,
      record.resultingBalance,
      record.prescription?.code ?? "",
      record.prescription?.format ?? "",
      record.prescription?.patientName ?? "",
      record.prescription?.patientRut ?? "",
      record.prescription?.prescriberName ?? "",
      record.prescription?.prescriberRut ?? "",
      `${record.user.firstName} ${record.user.lastName}`.trim() ||
        record.user.username,
    ]);
  }

  await sendWorkbook(
    res,
    workbook,
    `libro-isp-controlados-${report.filters.rangeKey}.xlsx`,
  );
};

export const expirationsExcel = async (req: Request, res: Response) => {
  const report = await service.expirationsReport(
    periodQuerySchema.parse(req.query),
  );
  const workbook = new ExcelJS.Workbook();

  const sheet = buildSheet(
    workbook,
    "Vencimientos",
    "Bajas por vencimiento",
    `Rango aplicado: ${report.filters.range}`,
    `Bajas: ${report.count} | Unidades retiradas: ${report.removedUnits}`,
    [
      { header: "Fecha y hora", width: 18 },
      { header: "Producto", width: 32 },
      { header: "Lote", width: 16 },
      { header: "Vencimiento", width: 14 },
      { header: "Ubicación", width: 22 },
      { header: "Cantidad", width: 11 },
      { header: "Usuario", width: 26 },
    ],
  );

  for (const movement of report.movements) {
    sheet.addRow([
      fmtDateTime(movement.occurredAt),
      movement.product.name,
      movement.batch.batchNumber,
      fmtDate(movement.batch.expirationDate),
      movement.originLocation?.name ?? "",
      movement.quantity,
      `${movement.user.firstName} ${movement.user.lastName}`,
    ]);
  }

  await sendWorkbook(
    res,
    workbook,
    `reporte-vencimientos-${report.filters.rangeKey}.xlsx`,
  );
};

// ======================================================
// EXPORTACIÓN PDF
// ======================================================

export const salesPdf = async (req: Request, res: Response) => {
  const report = await service.salesReport(
    salesReportQuerySchema.parse(req.query),
  );

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="reporte-ventas-${report.filters.rangeKey}.pdf"`,
  );

  const doc = new PDFDocument({ margin: 40, size: "A4" });
  doc.pipe(res);

  doc.fontSize(16).text(`${COMPANY} - Reporte de ventas`, { align: "center" });
  doc.moveDown(0.5);

  doc.fontSize(10).text(`Rango aplicado: ${report.filters.range}`);
  doc.text(
    `Condición: ${report.filters.conditionLabel} | Vendedor: ${report.filters.sellerName} | Documento: ${report.filters.documentTypeLabel}`,
  );
  doc.moveDown(0.5);

  doc.fontSize(11).text(`Ventas: ${report.summary.count}`);
  doc.text(`Total: ${money(report.summary.total)}`);
  doc.text(`Descuentos: ${money(report.summary.discounts)}`);
  doc.text(
    `Ítems sin receta: ${report.summary.byCondition.NONE.units} | Receta simple: ${report.summary.byCondition.SIMPLE.units} | Receta retenida: ${report.summary.byCondition.RETAINED.units}`,
  );
  doc.moveDown();

  doc.fontSize(9).font("Helvetica-Bold");
  doc.text("Fecha        Código               Vendedor            Documento   Condición              Total", {
    continued: false,
  });
  doc.font("Helvetica");

  for (const sale of report.sales) {
    const conditions = [
      ...new Set(sale.items.map((item) => conditionText(item.saleCondition))),
    ].join("/");

    doc.text(
      `${fmtDate(sale.saleDate)}  ${sale.code.slice(0, 18).padEnd(18)} ${`${sale.seller.firstName} ${sale.seller.lastName}`.slice(0, 18).padEnd(18)} ${
        sale.taxDocument?.type === "INVOICE" ? "Factura" : "Boleta"
      }   ${conditions.slice(0, 20).padEnd(20)} ${money(Number(sale.totalAmount))}`,
    );
  }

  doc.moveDown();
  doc
    .fontSize(8)
    .fillColor("#555555")
    .text(
      "Documento generado automáticamente. Solo incluye los registros que cumplen los filtros indicados.",
    );

  doc.end();
};

const createPdfStream = (
  res: Response,
  filename: string,
  title: string,
  subtitle: string,
) => {
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

  const doc = new PDFDocument({ margin: 40, size: "A4" });
  doc.pipe(res);

  doc.fontSize(16).text(`${COMPANY} - ${title}`, { align: "center" });
  doc.moveDown(0.4);
  doc.fontSize(10).text(subtitle);
  doc.moveDown(0.8);
  return doc;
};

export const inventoryPdf = async (_req: Request, res: Response) => {
  const report = await service.inventoryReport();
  const doc = createPdfStream(
    res,
    "reporte-inventario.pdf",
    "Reporte de inventario",
    "Stock vigente por producto (excluye lotes vencidos o en cuarentena).",
  );

  doc.fontSize(9).font("Helvetica-Bold");
  doc.text("SKU          Producto                    Categoría          Stock   Mínimo  Estado");
  doc.font("Helvetica");

  for (const row of report) {
    doc.text(
      `${row.sku.slice(0, 12).padEnd(12)} ${row.name.slice(0, 26).padEnd(26)} ${row.category.slice(0, 18).padEnd(18)} ${String(row.stock).padStart(5)}   ${String(row.minimumStock).padStart(6)}  ${row.lowStock ? "BAJO" : "OK"}`,
    );
  }

  doc.end();
};

export const purchasesPdf = async (req: Request, res: Response) => {
  const report = await service.purchasesReport(periodQuerySchema.parse(req.query));
  const doc = createPdfStream(
    res,
    `reporte-compras-${report.filters.rangeKey}.pdf`,
    "Reporte de compras",
    `Rango aplicado: ${report.filters.range}`,
  );

  doc.fontSize(9).font("Helvetica-Bold");
  doc.text("Fecha        Código           Proveedor                  Estado              Total");
  doc.font("Helvetica");

  for (const order of report.orders) {
    doc.text(
      `${fmtDate(order.orderDate)}  ${order.code.slice(0, 15).padEnd(15)} ${order.supplier.businessName.slice(0, 25).padEnd(25)} ${order.status.slice(0, 18).padEnd(18)} ${money(Number(order.totalAmount))}`,
    );
  }

  doc.end();
};

export const cashPdf = async (req: Request, res: Response) => {
  const report = await service.cashReport(periodQuerySchema.parse(req.query));
  const doc = createPdfStream(
    res,
    `reporte-caja-${report.filters.rangeKey}.pdf`,
    "Reporte de caja",
    `Rango aplicado: ${report.filters.range}`,
  );

  doc.fontSize(9).font("Helvetica-Bold");
  doc.text("Apertura          Caja            Usuario          Estado    Inicial     Esperado    Diferencia");
  doc.font("Helvetica");

  for (const session of report.sessions) {
    doc.text(
      `${fmtDateTime(session.openedAt)}  ${session.cashRegister.name.slice(0, 14).padEnd(14)} ${session.openedBy.username.slice(0, 15).padEnd(15)} ${session.status.padEnd(8)} ${money(Number(session.openingAmount)).padStart(9)}  ${session.expectedAmount === null ? "-".padStart(10) : money(Number(session.expectedAmount)).padStart(10)}  ${session.differenceAmount === null ? "-".padStart(10) : money(Number(session.differenceAmount)).padStart(10)}`,
    );
  }

  doc.end();
};

export const controlledPdf = async (req: Request, res: Response) => {
  const report = await service.controlledReport(periodQuerySchema.parse(req.query));
  const doc = createPdfStream(
    res,
    `libro-isp-controlados-${report.filters.rangeKey}.pdf`,
    "Libro interno de medicamentos controlados (formato ISP)",
    `Rango aplicado: ${report.filters.range}`,
  );

  doc
    .fontSize(8)
    .fillColor("#9b1c1c")
    .text(
      "Libro interno ampliado de trazabilidad (folios, saldos y receta). No constituye el Libro oficial de Controlados del ISP ni un envío oficial.",
      { align: "center" },
    );
  doc.moveDown(0.6).fillColor("black");

  doc.fontSize(8).font("Helvetica-Bold");
  doc.text(
    "Folio       Fecha             Mov.        Producto              Lote       Ant  Ent  Sal  Res  Receta / Prescriptor",
  );
  doc.font("Helvetica");

  for (const record of report.records) {
    const folio = (record.folioCode ?? "-").slice(0, 10).padEnd(10);
    const rxInfo = record.prescription
      ? `${record.prescription.code} (${record.prescription.patientRut} / ${record.prescription.prescriberName})`
      : "-";
    doc.text(
      `${folio}  ${fmtDateTime(record.occurredAt)}  ${record.movementType.slice(0, 10).padEnd(10)}  ${record.product.name.slice(0, 20).padEnd(20)}  ${(record.batch?.batchNumber ?? "-").slice(0, 9).padEnd(9)}  ${String(record.previousBalance).padStart(3)}  ${String(record.entryQuantity).padStart(3)}  ${String(record.exitQuantity).padStart(3)}  ${String(record.resultingBalance).padStart(3)}  ${rxInfo.slice(0, 34)}`,
    );
  }

  doc.end();
};

export const expirationsPdf = async (req: Request, res: Response) => {
  const report = await service.expirationsReport(periodQuerySchema.parse(req.query));
  const doc = createPdfStream(
    res,
    `reporte-vencimientos-${report.filters.rangeKey}.pdf`,
    "Reporte de vencimientos",
    `Rango aplicado: ${report.filters.range}`,
  );

  doc.fontSize(9).font("Helvetica-Bold");
  doc.text("Fecha        Vencimiento  Lote           Producto                     Cant.  Usuario");
  doc.font("Helvetica");

  for (const movement of report.movements) {
    doc.text(
      `${fmtDate(movement.occurredAt)}  ${fmtDate(movement.batch.expirationDate)}   ${movement.batch.batchNumber.slice(0, 13).padEnd(13)} ${movement.product.name.slice(0, 27).padEnd(27)} ${String(movement.quantity).padStart(5)}  ${movement.user.username}`,
    );
  }

  doc.end();
};
