import {
  FileSpreadsheet,
  FileText,
  PackageSearch,
  RefreshCcw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PageLoader } from "../components/feedback/PageLoader";
import { PageHeader } from "../components/ui/PageHeader";
import { ResponsiveTable } from "../components/ui/ResponsiveTable";
import { useAuth } from "../context/AuthContext";
import { api, getApiErrorMessage } from "../lib/api";
import { translateChoiceLabel } from "../lib/choiceLabels";
import { saleConditionLabel } from "../lib/saleConditions";

type ControlledPrescription = {
  id: string;
  code: string;
  format: "PHYSICAL" | "DIGITAL";
  condition: string;
  status: string;
  patientRut: string;
  patientName: string;
  prescriberName: string;
  prescriberRut: string | null;
  prescriberLicense: string | null;
  issuedAt: string;
  expiresAt: string;
};

type ControlledRecord = {
  id: string;
  recordNumber: string;
  folioNumber: number | null;
  folioCode: string | null;
  previousBalance: number;
  entryQuantity: number;
  exitQuantity: number;
  resultingBalance: number;
  movementType: string;
  status: string;
  quantity: number;
  reason: string | null;
  occurredAt: string;
  product: {
    id: string;
    sku: string;
    name: string;
    productType: string;
    prescriptionType: string;
    controlledCategory?: string;
  };
  batch: {
    id: string;
    batchNumber: string;
    expirationDate: string;
  } | null;
  user: {
    id: string;
    firstName: string;
    lastName: string;
    username: string;
  };
  sale: { id: string; code: string; saleDate: string } | null;
  prescription: ControlledPrescription | null;
};

type ControlledResponse = {
  items: ControlledRecord[];
  meta: { page: number; limit: number; total: number; pages: number };
};

const MOVEMENT_TYPES = [
  "PURCHASE_RECEIPT",
  "DISPENSATION",
  "RETURN",
  "ADJUSTMENT_IN",
  "ADJUSTMENT_OUT",
  "DESTRUCTION",
];

const emptyRows: ControlledRecord[] = [];

const formatDateTime = (value: string) =>
  new Date(value).toLocaleString("es-CL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("es-CL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

export const ControlledPage = () => {
  const { hasPermission } = useAuth();
  const canExport = hasPermission("reports.export");

  const [rows, setRows] = useState<ControlledRecord[]>(emptyRows);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [movementType, setMovementType] = useState("ALL");
  const [controlledCategory, setControlledCategory] = useState("ALL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<"xlsx" | "pdf" | null>(null);
  const [error, setError] = useState("");

  const buildQuery = useCallback(() => {
    const params = new URLSearchParams();
    params.set("limit", "100");
    if (appliedSearch) params.set("search", appliedSearch);
    if (movementType !== "ALL") params.set("movementType", movementType);
    if (controlledCategory !== "ALL") {
      params.set("controlledCategory", controlledCategory);
    }
    if (from) params.set("from", from);
    if (to) params.set("to", to);

    return params.toString();
  }, [appliedSearch, controlledCategory, from, movementType, to]);

  useEffect(() => {
    let active = true;
    const query = buildQuery();

    api
      .get<ControlledResponse>(`/controlled-drugs?${query}`)
      .then((response) => {
        if (!active) return;
        setRows(response.data.items ?? []);
        setError("");
        setLoading(false);
      })
      .catch((requestError: unknown) => {
        if (!active) return;
        setError(getApiErrorMessage(requestError));
        setRows([]);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [buildQuery, reloadToken]);

  const refresh = () => {
    setLoading(true);
    setReloadToken((value) => value + 1);
  };

  const downloadExport = async (format: "xlsx" | "pdf") => {
    if (from && to && from > to) {
      setError("La fecha «Desde» no puede ser posterior a la fecha «Hasta».");
      return;
    }

    setError("");
    setExporting(format);
    try {
      const params = new URLSearchParams();
      if (from && to) {
        params.set("range", "custom");
        params.set("from", from);
        params.set("to", to);
      } else {
        params.set("range", "all");
      }

      const response = await api.get<Blob>(
        `/reports/controlled.${format}?${params.toString()}`,
        { responseType: "blob" },
      );

      const blob =
        response.data instanceof Blob
          ? response.data
          : new Blob([response.data]);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `libro-isp-controlados.${format}`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (exportError: unknown) {
      setError(getApiErrorMessage(exportError));
    } finally {
      setExporting(null);
    }
  };

  const summary = useMemo(
    () => ({
      dispensations: rows.filter((row) => row.movementType === "DISPENSATION")
        .length,
      prescriptions: new Set(
        rows
          .map((row) => row.prescription?.id)
          .filter((id): id is string => Boolean(id)),
      ).size,
      entries: rows.reduce((sum, row) => sum + row.entryQuantity, 0),
      exits: rows.reduce((sum, row) => sum + row.exitQuantity, 0),
    }),
    [rows],
  );

  const applySearch = () => {
    setAppliedSearch(search.trim());
  };

  return (
    <div className="module-v2">
      <PageHeader
        eyebrow="Control Legal"
        title="Libro ISP — Registro interno de controlados"
        description="Libro interno ampliado con folio correlativo, saldos por producto y respaldo de receta/prescriptor. No sustituye ni se conecta automáticamente con una plataforma oficial del ISP."
        actions={
          <div className="module-toolbar-actions">
            {canExport ? (
              <>
                <button
                  className="button button--secondary"
                  onClick={() => void downloadExport("xlsx")}
                  disabled={exporting !== null}
                >
                  <FileSpreadsheet size={17} />
                  {exporting === "xlsx" ? "Exportando..." : "Excel Libro ISP"}
                </button>
                <button
                  className="button button--secondary"
                  onClick={() => void downloadExport("pdf")}
                  disabled={exporting !== null}
                >
                  <FileText size={17} />
                  {exporting === "pdf" ? "Exportando..." : "PDF Libro ISP"}
                </button>
              </>
            ) : null}
            <button
              className="button button--secondary"
              onClick={refresh}
              disabled={loading}
            >
              <RefreshCcw size={17} />
              Actualizar
            </button>
          </div>
        }
      />

      <div className="alert" role="status">
        <ShieldCheck size={16} />
        <span>
          Libro interno inmutable (append-only) alimentado desde recepciones,
          dispensaciones con receta retenida y anulaciones. Incluye folio
          correlativo, saldos por producto y datos mínimos de receta. No
          constituye envío ni integración oficial con el ISP.
        </span>
      </div>

      {error ? <div className="alert alert--error">{error}</div> : null}

      <section className="module-v2__kpis">
        <article className="module-kpi">
          <span className="module-kpi__icon module-kpi__icon--violet">
            <PackageSearch size={19} />
          </span>
          <div>
            <span>Dispensaciones</span>
            <strong>{summary.dispensations}</strong>
            <small>Salidas por receta retenida</small>
          </div>
        </article>
        <article className="module-kpi">
          <span className="module-kpi__icon module-kpi__icon--blue">
            <FileText size={19} />
          </span>
          <div>
            <span>Recetas vinculadas</span>
            <strong>{summary.prescriptions}</strong>
            <small>Con folio y prescriptor</small>
          </div>
        </article>
        <article className="module-kpi">
          <span className="module-kpi__icon module-kpi__icon--amber">
            <ShieldCheck size={19} />
          </span>
          <div>
            <span>Entradas / Salidas</span>
            <strong>
              +{summary.entries} / -{summary.exits}
            </strong>
            <small>Unidades en el listado</small>
          </div>
        </article>
      </section>

      <section className="module-panel">
        <div className="module-panel__header module-panel__header--filters">
          <div>
            <span className="module-panel__eyebrow">Libro ISP</span>
            <h2>Movimientos y saldos</h2>
          </div>
          <div className="module-filters" style={{ flexWrap: "wrap", gap: 10 }}>
            <label className="module-search">
              <Search size={16} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") applySearch();
                }}
                placeholder="Folio, producto, receta, RUT o validador..."
              />
            </label>
            <select
              className="module-select"
              value={movementType}
              onChange={(event) => setMovementType(event.target.value)}
            >
              <option value="ALL">Todo movimiento</option>
              {MOVEMENT_TYPES.map((value) => (
                <option value={value} key={value}>
                  {translateChoiceLabel(value)}
                </option>
              ))}
            </select>
            <select
              className="module-select"
              value={controlledCategory}
              onChange={(event) => setControlledCategory(event.target.value)}
            >
              <option value="ALL">Todos los controlados</option>
              <option value="PSYCHOTROPIC">Psicotrópicos</option>
              <option value="NARCOTIC">Estupefacientes</option>
            </select>
            <label className="module-select" style={{ display: "grid", gap: 2 }}>
              <span style={{ fontSize: "0.62rem", color: "#6b7a74" }}>Desde</span>
              <input
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
            </label>
            <label className="module-select" style={{ display: "grid", gap: 2 }}>
              <span style={{ fontSize: "0.62rem", color: "#6b7a74" }}>Hasta</span>
              <input
                type="date"
                value={to}
                onChange={(event) => setTo(event.target.value)}
              />
            </label>
          </div>
        </div>

        {loading ? (
          <PageLoader />
        ) : rows.length ? (
          <ResponsiveTable
            rows={rows}
            getKey={(row) => row.id}
            columns={[
              {
                key: "folio",
                header: "Folio / Mov.",
                render: (row) => (
                  <div className="cell-stack">
                    <strong>{row.folioCode ?? row.recordNumber}</strong>
                    <span>{translateChoiceLabel(row.movementType)}</span>
                  </div>
                ),
              },
              {
                key: "product",
                header: "Producto",
                render: (row) => (
                  <div className="cell-stack">
                    <strong>{row.product.name}</strong>
                    <span>
                      {row.product.sku} ·{" "}
                      {saleConditionLabel(row.product.prescriptionType)}
                      {row.product.controlledCategory &&
                      row.product.controlledCategory !== "NONE"
                        ? ` · ${translateChoiceLabel(row.product.controlledCategory)}`
                        : ""}
                    </span>
                  </div>
                ),
              },
              {
                key: "batch",
                header: "Lote",
                render: (row) =>
                  row.batch ? (
                    <div className="cell-stack">
                      <strong>{row.batch.batchNumber}</strong>
                      <span>Vence {formatDate(row.batch.expirationDate)}</span>
                    </div>
                  ) : (
                    <span>—</span>
                  ),
              },
              {
                key: "balances",
                header: "Saldo (Ant / Mov / Res)",
                render: (row) => (
                  <div className="cell-stack">
                    <strong>
                      {row.previousBalance}{" "}
                      {row.entryQuantity > 0
                        ? `+${row.entryQuantity}`
                        : row.exitQuantity > 0
                          ? `-${row.exitQuantity}`
                          : "0"}{" "}
                      = {row.resultingBalance}
                    </strong>
                    <span>
                      Ant: {row.previousBalance} · Rest: {row.resultingBalance}
                    </span>
                  </div>
                ),
              },
              {
                key: "prescription",
                header: "Receta / Prescriptor",
                render: (row) =>
                  row.prescription ? (
                    <div className="cell-stack">
                      <strong>
                        Receta {row.prescription.code} (
                        {row.prescription.format === "DIGITAL"
                          ? "Digital"
                          : "Física"}
                        )
                      </strong>
                      <span>
                        Retira: {row.prescription.patientName} (
                        {row.prescription.patientRut})
                      </span>
                      <span>
                        Prescriptor: {row.prescription.prescriberName}
                        {row.prescription.prescriberRut
                          ? ` (${row.prescription.prescriberRut})`
                          : ""}
                      </span>
                    </div>
                  ) : (
                    <div className="cell-stack">
                      <span>{row.sale ? `Venta ${row.sale.code}` : "—"}</span>
                      <span>{row.reason ?? "Sin receta asociada"}</span>
                    </div>
                  ),
              },
              {
                key: "occurredAt",
                header: "Fecha y hora",
                render: (row) => formatDateTime(row.occurredAt),
              },
              {
                key: "validator",
                header: "Validador",
                render: (row) => (
                  <div className="cell-stack">
                    <strong>
                      {`${row.user.firstName} ${row.user.lastName}`.trim() ||
                        row.user.username}
                    </strong>
                    <span>{row.user.username}</span>
                  </div>
                ),
              },
            ]}
          />
        ) : (
          <div className="module-empty">
            <span className="module-empty__icon">
              <PackageSearch size={27} />
            </span>
            <strong>Sin movimientos</strong>
            <p>
              El Libro ISP se llenará automáticamente al dispensar productos con
              receta retenida o recepcionar compras de controlados.
            </p>
          </div>
        )}
      </section>
    </div>
  );
};
