import {
  Download,
  FileSpreadsheet,
  FileText,
  PackageSearch,
  ReceiptText,
  ShieldCheck,
  ShoppingBag,
  TriangleAlert,
  WalletCards,
} from "lucide-react";
import { useCallback, useMemo, useState } from "react";

import { useAuth } from "../context/AuthContext";
import { useResource } from "../hooks/useResource";
import { api, getApiErrorMessage } from "../lib/api";
import { PageHeader } from "../components/ui/PageHeader";
import {
  SALE_CONDITIONS,
  saleConditionLabel,
} from "../lib/saleConditions";

type RangeKey = "today" | "last7" | "currentMonth" | "last30" | "custom";

type Seller = {
  id: string;
  firstName: string;
  lastName: string;
  username: string;
};

const RANGES: { value: RangeKey; label: string }[] = [
  { value: "today", label: "Hoy" },
  { value: "last7", label: "Últimos 7 días" },
  { value: "currentMonth", label: "Mes actual" },
  { value: "last30", label: "Últimos 30 días" },
  { value: "custom", label: "Personalizado" },
];

const RANGE_FILE_SUFFIX: Record<RangeKey, string> = {
  today: "hoy",
  last7: "7dias",
  currentMonth: "mes-actual",
  last30: "30dias",
  custom: "personalizado",
};

const DOCUMENT_TYPES = [
  { value: "RECEIPT", label: "Boleta" },
  { value: "INVOICE", label: "Factura" },
];

type ReportCard = {
  key: string;
  title: string;
  description: string;
  tag: string;
  icon: typeof ReceiptText;
  formats: Array<{ format: "xlsx" | "pdf"; path: string; label: string }>;
  requiresRange?: boolean;
};

const REPORTS: ReportCard[] = [
  {
    key: "sales",
    title: "Reporte de ventas",
    description:
      "Ventas, condición de venta, vendedor, validador y documento.",
    tag: "Comercial",
    icon: ReceiptText,
    requiresRange: true,
    formats: [
      { format: "xlsx", path: "/reports/sales.xlsx", label: "Excel" },
      { format: "pdf", path: "/reports/sales.pdf", label: "PDF" },
    ],
  },
  {
    key: "inventory",
    title: "Reporte de inventario",
    description:
      "Stock disponible por producto, condición de venta y nivel crítico. Excluye lotes vencidos.",
    tag: "Inventario",
    icon: PackageSearch,
    formats: [
      { format: "xlsx", path: "/reports/inventory.xlsx", label: "Excel" },
      { format: "pdf", path: "/reports/inventory.pdf", label: "PDF" },
    ],
  },
  {
    key: "purchases",
    title: "Reporte de compras",
    description: "Órdenes de compra y recepciones del período seleccionado.",
    tag: "Abastecimiento",
    icon: ShoppingBag,
    requiresRange: true,
    formats: [
      { format: "xlsx", path: "/reports/purchases.xlsx", label: "Excel" },
      { format: "pdf", path: "/reports/purchases.pdf", label: "PDF" },
    ],
  },
  {
    key: "cash",
    title: "Reporte de caja",
    description: "Sesiones, aperturas, cierres y diferencias del período.",
    tag: "Tesorería",
    icon: WalletCards,
    requiresRange: true,
    formats: [
      { format: "xlsx", path: "/reports/cash.xlsx", label: "Excel" },
      { format: "pdf", path: "/reports/cash.pdf", label: "PDF" },
    ],
  },
  {
    key: "controlled",
    title: "Libro ISP (Controlados)",
    description:
      "Libro interno ampliado con folios, saldos por producto y respaldo de receta/prescriptor (solo lectura).",
    tag: "Control interno",
    icon: ShieldCheck,
    requiresRange: true,
    formats: [
      { format: "xlsx", path: "/reports/controlled.xlsx", label: "Excel" },
      { format: "pdf", path: "/reports/controlled.pdf", label: "PDF" },
    ],
  },
  {
    key: "expirations",
    title: "Bajas por vencimiento",
    description:
      "Medicamentos vencidos retirados de vitrina y bodega, con lote, cantidad y usuario.",
    tag: "Vencimientos",
    icon: TriangleAlert,
    requiresRange: true,
    formats: [
      { format: "xlsx", path: "/reports/expirations.xlsx", label: "Excel" },
      { format: "pdf", path: "/reports/expirations.pdf", label: "PDF" },
    ],
  },
];

export const ReportsPage = () => {
  const { hasPermission } = useAuth();
  const canExport = hasPermission("reports.export");
  const [range, setRange] = useState<RangeKey>("last30");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [condition, setCondition] = useState("ALL");
  const [documentType, setDocumentType] = useState("ALL");
  const [sellerId, setSellerId] = useState("ALL");
  const [downloadError, setDownloadError] = useState("");
  const [downloading, setDownloading] = useState<string | null>(null);

  const sellerSelector = useCallback(
    (payload: { sellers: Seller[] }) => payload.sellers,
    [],
  );
  const sellersRes = useResource<Seller[], { sellers: Seller[] }>(
    "/reports/sellers",
    sellerSelector,
  );
  const sellers = useMemo(() => sellersRes.data ?? [], [sellersRes.data]);

  const customIncomplete =
    range === "custom" && (from.trim() === "" || to.trim() === "");
  const customRangeInvalid =
    range === "custom" && Boolean(from) && Boolean(to) && from > to;
  const downloadBlocked = customIncomplete || customRangeInvalid;

  const rangeLabel =
    RANGES.find((option) => option.value === range)?.label ?? "Últimos 30 días";

  const queryString = () => {
    const params = new URLSearchParams();

    if (range === "custom") {
      params.set("from", from);
      params.set("to", to);
    } else {
      params.set("range", range);
    }

    if (condition !== "ALL") params.set("condition", condition);
    if (documentType !== "ALL") params.set("documentType", documentType);
    if (sellerId !== "ALL") params.set("sellerId", sellerId);

    return params.toString();
  };

  const download = async (path: string, filename: string) => {
    if (!canExport) return;

    if (customIncomplete) {
      setDownloadError(
        "Selecciona la fecha «Desde» y «Hasta» para el rango personalizado.",
      );
      return;
    }

    if (customRangeInvalid) {
      setDownloadError(
        "La fecha «Desde» no puede ser posterior a la fecha «Hasta».",
      );
      return;
    }

    setDownloadError("");
    setDownloading(path);

    try {
      const response = await api.get<Blob>(`${path}?${queryString()}`, {
        responseType: "blob",
      });

      const blob =
        response.data instanceof Blob
          ? response.data
          : new Blob([response.data]);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error: unknown) {
      setDownloadError(
        getApiErrorMessage(error) || "No fue posible descargar el reporte",
      );
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="module-v2">
      <PageHeader
        eyebrow="Análisis"
        title="Reportes"
        description="Exporta solo los registros que cumplen el rango y los filtros seleccionados."
      />

      {downloadError ? (
        <div className="alert alert--error">{downloadError}</div>
      ) : null}

      <section className="reports-v2__intro">
        <div>
          <span className="reports-v2__intro-icon">
            <ShieldCheck size={22} />
          </span>
          <div>
            <strong>Filtros obligatorios antes de exportar</strong>
            <p>
              El rango de fechas aplicado se imprime en el encabezado del
              archivo. No se exporta el histórico completo por defecto.
            </p>
          </div>
        </div>
      </section>

      <section className="module-panel">
        <div className="module-panel__header">
          <div>
            <span className="module-panel__eyebrow">Filtros</span>
            <h2>Rango y criterios</h2>
          </div>
        </div>
        <div className="module-filters" style={{ flexWrap: "wrap", gap: 12 }}>
          <div
            role="group"
            aria-label="Accesos rápidos de rango de fechas"
            style={{ display: "flex", gap: 8, flexWrap: "wrap", width: "100%" }}
          >
            {RANGES.map((option) => (
              <button
                type="button"
                key={option.value}
                className={`button ${
                  range === option.value
                    ? "button--primary"
                    : "button--secondary"
                }`}
                aria-pressed={range === option.value}
                onClick={() => {
                  setRange(option.value);
                  setDownloadError("");
                }}
              >
                {option.label}
              </button>
            ))}
          </div>

          {range === "custom" ? (
            <>
              <label className="module-select" style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: "0.68rem", color: "#6b7a74" }}>
                  Desde
                </span>
                <input
                  type="date"
                  value={from}
                  onChange={(event) => setFrom(event.target.value)}
                />
              </label>
              <label className="module-select" style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: "0.68rem", color: "#6b7a74" }}>
                  Hasta
                </span>
                <input
                  type="date"
                  value={to}
                  onChange={(event) => setTo(event.target.value)}
                />
              </label>
            </>
          ) : null}

          <label className="module-select" style={{ display: "grid", gap: 4 }}>
            <span style={{ fontSize: "0.68rem", color: "#6b7a74" }}>
              Condición de venta
            </span>
            <select
              value={condition}
              onChange={(event) => setCondition(event.target.value)}
            >
              <option value="ALL">Todas</option>
              {SALE_CONDITIONS.map((value) => (
                <option value={value} key={value}>
                  {saleConditionLabel(value)}
                </option>
              ))}
            </select>
          </label>

          <label className="module-select" style={{ display: "grid", gap: 4 }}>
            <span style={{ fontSize: "0.68rem", color: "#6b7a74" }}>
              Documento
            </span>
            <select
              value={documentType}
              onChange={(event) => setDocumentType(event.target.value)}
            >
              <option value="ALL">Todos</option>
              {DOCUMENT_TYPES.map((option) => (
                <option value={option.value} key={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="module-select" style={{ display: "grid", gap: 4 }}>
            <span style={{ fontSize: "0.68rem", color: "#6b7a74" }}>
              Vendedor
            </span>
            <select
              value={sellerId}
              onChange={(event) => setSellerId(event.target.value)}
            >
              <option value="ALL">Todos</option>
              {sellers.map((seller) => (
                <option value={seller.id} key={seller.id}>
                  {seller.firstName} {seller.lastName} ({seller.username})
                </option>
              ))}
            </select>
          </label>
        </div>
        <p style={{ margin: "10px 16px 16px", color: "#6b7a74", fontSize: "0.72rem" }}>
          Rango seleccionado: <strong>{rangeLabel}</strong>
          {range === "custom" && from && to ? ` (${from} a ${to})` : ""}. Los
          filtros de condición, documento y vendedor se aplican a las ventas.
        </p>
      </section>

      <section className="reports-v2__grid">
        {REPORTS.map((report) => {
          const Icon = report.icon;
          return (
            <article className="report-card report-card--v2" key={report.key}>
              <div className="report-card__top">
                <span className="report-card__icon">
                  <Icon size={22} />
                </span>
                <span className="report-card__tag">{report.tag}</span>
              </div>

              <h2>{report.title}</h2>
              <p>{report.description}</p>

              <div className="report-card__meta">
                <span>
                  {report.requiresRange ? "Rango aplicado" : "Contenido"}
                </span>
                <strong>
                  {report.requiresRange ? rangeLabel : "Inventario actual"}
                </strong>
              </div>

              {canExport ? (
                <div className="report-card__actions">
                  {report.formats.map((format) => (
                    <button
                      className="button button--secondary"
                      key={format.format}
                      disabled={downloading !== null || downloadBlocked}
                      onClick={() =>
                        void download(
                          format.path,
                          `${report.key === "sales" ? "reporte-ventas" : `reporte-${report.key}`}-${RANGE_FILE_SUFFIX[range]}.${format.format}`,
                        )
                      }
                    >
                      {format.format === "xlsx" ? (
                        <FileSpreadsheet size={17} />
                      ) : (
                        <FileText size={17} />
                      )}
                      {format.label}
                    </button>
                  ))}
                </div>
              ) : (
                <p style={{ color: "#88958f", fontSize: "0.72rem" }}>
                  Tu rol no tiene permiso para exportar.
                </p>
              )}
            </article>
          );
        })}
      </section>

      <section className="module-panel">
        <div className="module-panel__header">
          <div>
            <span className="module-panel__eyebrow">Ayuda</span>
            <h2>¿Cómo se generan los archivos?</h2>
          </div>
          <Download size={18} />
        </div>
        <div style={{ padding: "0 16px 18px", color: "#5b6a64", fontSize: "0.78rem", lineHeight: 1.6 }}>
          <p>
            Cada exportación consulta el backend con el rango y los filtros
            elegidos. El encabezado del Excel o PDF indica la condición, el
            vendedor y el tipo de documento aplicados.
          </p>
          <p>
            El registro interno de controlados y las bajas por vencimiento son de solo lectura: se
            alimentan automáticamente desde el POS, la recepción de compras y el
            proceso de vencimientos.
          </p>
        </div>
      </section>
    </div>
  );
};
