import { AlertTriangle, Plus, RefreshCcw } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import {
  BatchStockTable,
  type BlockedBatchItem,
  type InventoryAlertItem,
  type InventoryLocationItem,
  type InventoryStockItem,
} from "../components/inventory/BatchStockTable";
import { ActionModal, type ActionField } from "../components/ui/ActionModal";
import { PageLoader } from "../components/feedback/PageLoader";
import { PageHeader } from "../components/ui/PageHeader";
import { useAuth } from "../context/AuthContext";
import { useResource } from "../hooks/useResource";
import { api } from "../lib/api";
import { nullable, numeric, runApiAction } from "../lib/actionHelpers";

type FormValues = Record<string, string | number | boolean>;

const norm = (v: string) =>
  v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const adjustFields: ActionField[] = [
  {
    name: "quantityDelta",
    label: "Ajuste (+/-)",
    type: "number",
    required: true,
  },
  { name: "reason", label: "Motivo", required: true },
];

export const InventoryPage = () => {
  const { hasPermission } = useAuth();
  const canUpdate = hasPermission("inventory.update");
  const canAdjust = hasPermission("inventory.adjust");

  const [q, setQ] = useState("");
  const [modal, setModal] = useState<"adjust" | "transfer" | null>(null);
  const [selected, setSelected] = useState<InventoryStockItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  const stockSel = useCallback(
    (p: { items: InventoryStockItem[] }) => p.items,
    [],
  );
  const locSel = useCallback(
    (p: { locations: InventoryLocationItem[] }) => p.locations,
    [],
  );
  const alertSel = useCallback(
    (p: { alerts: InventoryAlertItem[] }) => p.alerts,
    [],
  );
  const blockedSel = useCallback(
    (p: { items: BlockedBatchItem[] }) => p.items,
    [],
  );

  const stockRes = useResource<
    InventoryStockItem[],
    { items: InventoryStockItem[] }
  >("/inventory/stock?limit=100", stockSel);
  const locRes = useResource<
    InventoryLocationItem[],
    { locations: InventoryLocationItem[] }
  >("/inventory/locations", locSel);
  const alertRes = useResource<
    InventoryAlertItem[],
    { alerts: InventoryAlertItem[] }
  >("/inventory/alerts", alertSel);
  const blockedRes = useResource<
    BlockedBatchItem[],
    { items: BlockedBatchItem[] }
  >("/inventory/batches?blocked=true&limit=100", blockedSel);

  const rows = useMemo(() => stockRes.data ?? [], [stockRes.data]);
  const locations = useMemo(() => locRes.data ?? [], [locRes.data]);
  const alerts = useMemo(() => alertRes.data ?? [], [alertRes.data]);
  const blockedBatches = useMemo(
    () => blockedRes.data ?? [],
    [blockedRes.data],
  );

  const filtered = useMemo(
    () =>
      rows.filter(
        (r) =>
          !q ||
          norm(
            [
              r.batch.product.name,
              r.batch.product.sku,
              r.batch.batchNumber,
              r.location.name,
            ].join(" "),
          ).includes(norm(q)),
      ),
    [rows, q],
  );

  const available = useMemo(
    () =>
      rows.reduce((s, r) => s + Math.max(0, r.quantity - r.reservedQuantity), 0),
    [rows],
  );
  const expired = blockedBatches.length;
  const pendingAlertsList = useMemo(
    () => alerts.filter((a) => a.status === "PENDING"),
    [alerts],
  );
  const pendingAlerts = pendingAlertsList.length;

  const close = () => {
    setModal(null);
    setSelected(null);
    setActionError("");
  };

  const reload = async () => {
    await Promise.all([
      stockRes.reload(),
      alertRes.reload(),
      blockedRes.reload(),
    ]);
  };

  const submit = async (v: FormValues) => {
    if (!selected) return;
    if (modal === "adjust") {
      await runApiAction(
        () =>
          api.post("/inventory/adjustments", {
            batchId: selected.batch.id,
            locationId: selected.location.id,
            quantityDelta: numeric(v.quantityDelta),
            reason: String(v.reason),
          }),
        setBusy,
        setActionError,
        async () => {
          await reload();
          close();
        },
      );
    }
    if (modal === "transfer") {
      await runApiAction(
        () =>
          api.post("/inventory/transfers", {
            batchId: selected.batch.id,
            originLocationId: selected.location.id,
            destinationLocationId: String(v.destinationLocationId),
            quantity: numeric(v.quantity),
            reason: nullable(v.reason),
          }),
        setBusy,
        setActionError,
        async () => {
          await reload();
          close();
        },
      );
    }
  };

  const scan = async () => {
    await runApiAction(
      () => api.post("/inventory/alerts/scan", { expiringDays: 30 }),
      setBusy,
      setActionError,
      reload,
    );
  };

  const resolveAlert = async (alertId: string) => {
    await runApiAction(
      () => api.patch(`/inventory/alerts/${alertId}/resolve`),
      setBusy,
      setActionError,
      reload,
    );
  };

  const archiveBatch = async (row: InventoryStockItem) => {
    if (
      !confirm(
        `¿Archivar las existencias del lote "${row.batch.batchNumber}" (${row.batch.product.name})? Se registrará la baja por archivo.`,
      )
    ) {
      return;
    }
    await runApiAction(
      () =>
        api.post("/inventory/adjustments", {
          batchId: row.batch.id,
          locationId: row.location.id,
          quantityDelta: -row.quantity,
          reason: "Lote archivado por administración",
        }),
      setBusy,
      setActionError,
      reload,
      "Lote archivado con éxito",
    );
  };

  const deleteBatch = async (row: InventoryStockItem) => {
    if (
      !confirm(
        `¿Eliminar las existencias del lote "${row.batch.batchNumber}" de ${row.location.name}?`,
      )
    ) {
      return;
    }
    await runApiAction(
      () =>
        api.post("/inventory/adjustments", {
          batchId: row.batch.id,
          locationId: row.location.id,
          quantityDelta: -row.quantity,
          reason: "Eliminación directa de existencias",
        }),
      setBusy,
      setActionError,
      reload,
      "Existencias eliminadas",
    );
  };

  const fields = useMemo<ActionField[]>(() => {
    if (modal === "adjust") return adjustFields;
    return [
      {
        name: "destinationLocationId",
        label: "Destino",
        type: "select",
        required: true,
        options: locations
          .filter((l) => l.id !== selected?.location.id && l.isActive)
          .map((l) => ({ value: l.id, label: l.name })),
      },
      {
        name: "quantity",
        label: "Cantidad",
        type: "number",
        min: 1,
        required: true,
      },
      { name: "reason", label: "Motivo" },
    ];
  }, [modal, locations, selected?.location.id]);

  return (
    <div className="module-v2">
      <PageHeader
        eyebrow="Inventario"
        title="Stock por lote"
        description="Existencias por ubicación, lote y vencimiento con enfoque FEFO."
        actions={
          <div className="module-toolbar-actions">
            <button
              className="button button--secondary"
              onClick={() => void reload()}
            >
              <RefreshCcw size={17} />
              Actualizar
            </button>
            {canAdjust ? (
              <button
                className="button button--primary"
                onClick={() => {
                  if (rows.length > 0) {
                    setSelected(rows[0]);
                    setModal("adjust");
                  } else {
                    alert("No hay existencias para ajustar.");
                  }
                }}
              >
                <Plus size={17} />
                Nuevo ajuste
              </button>
            ) : null}
            {canUpdate ? (
              <button
                className="button button--secondary"
                disabled={busy}
                onClick={() => void scan()}
                title="Busca lotes que vencerán dentro de los próximos 30 días"
              >
                <AlertTriangle size={17} />
                Escanear alertas (30 días)
              </button>
            ) : null}
          </div>
        }
      />
      {stockRes.loading ? <PageLoader /> : null}
      {stockRes.error || locRes.error || alertRes.error || blockedRes.error || actionError ? (
        <div className="alert alert--error">
          {stockRes.error ||
            locRes.error ||
            alertRes.error ||
            blockedRes.error ||
            actionError}
        </div>
      ) : null}
      {!stockRes.loading ? (
        <BatchStockTable
          rows={rows}
          filtered={filtered}
          pendingAlertsList={pendingAlertsList}
          blockedBatches={blockedBatches}
          available={available}
          expired={expired}
          pendingAlerts={pendingAlerts}
          query={q}
          busy={busy}
          canUpdate={canUpdate}
          canAdjust={canAdjust}
          onQueryChange={setQ}
          onResolveAlert={(alertId) => void resolveAlert(alertId)}
          onOpenAdjust={(row) => {
            setSelected(row);
            setModal("adjust");
          }}
          onOpenTransfer={(row) => {
            setSelected(row);
            setModal("transfer");
          }}
          onArchiveBatch={(row) => void archiveBatch(row)}
          onDeleteBatch={(row) => void deleteBatch(row)}
        />
      ) : null}
      <ActionModal
        open={Boolean(modal)}
        title={modal === "adjust" ? "Ajustar stock" : "Transferir stock"}
        fields={fields}
        busy={busy}
        error={actionError}
        onClose={close}
        onSubmit={submit}
      />
    </div>
  );
};
