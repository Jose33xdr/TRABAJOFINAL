import {
  AlertTriangle,
  Archive,
  ArrowLeftRight,
  Boxes,
  CheckCircle2,
  PackageCheck,
  Search,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { useMemo } from "react";
import { ResponsiveTable } from "../ui/ResponsiveTable";
import { StatusBadge } from "../ui/StatusBadge";
import { translateChoiceLabel } from "../../lib/choiceLabels";
import { saleConditionLabel } from "../../lib/saleConditions";

export type InventoryLocationItem = {
  id: string;
  code: string;
  name: string;
  type?: string;
  isActive: boolean;
};

export type InventoryStockItem = {
  id: string;
  quantity: number;
  reservedQuantity: number;
  location: InventoryLocationItem;
  batch: {
    id: string;
    batchNumber: string;
    expirationDate: string;
    product: {
      id: string;
      sku: string;
      name: string;
      productType?: string;
      salePrice?: number | string | null;
      prescriptionType?: string | null;
    };
  };
};

export type InventoryAlertItem = {
  id: string;
  type: string;
  status: string;
  title?: string;
  message?: string;
  product?: { name: string } | null;
  batch?: { batchNumber: string } | null;
};

export type BlockedBatchItem = {
  id: string;
  batchNumber: string;
  expirationDate: string;
  isBlocked: boolean;
  blockReason: string | null;
  product: { id: string; sku: string; name: string; productType?: string };
  stocks?: Array<{ quantity: number }>;
};

type GroupedBatchStock = {
  key: string;
  productId: string;
  productName: string;
  productSku: string;
  productType: string;
  batchNumber: string;
  expirationDate: string;
  salePrice: number;
  prescriptionType: string;
  stockVitrina: number;
  stockBodega: number;
  stockTotal: number;
  primaryStockRow: InventoryStockItem;
};

const clp = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});

type Props = {
  rows: InventoryStockItem[];
  filtered: InventoryStockItem[];
  pendingAlertsList: InventoryAlertItem[];
  blockedBatches: BlockedBatchItem[];
  available: number;
  expired: number;
  pendingAlerts: number;
  query: string;
  busy: boolean;
  canUpdate: boolean;
  canAdjust: boolean;
  onQueryChange: (value: string) => void;
  onResolveAlert: (alertId: string) => void;
  onOpenAdjust: (row: InventoryStockItem) => void;
  onOpenTransfer: (row: InventoryStockItem) => void;
  onArchiveBatch?: (row: InventoryStockItem) => void;
  onDeleteBatch?: (row: InventoryStockItem) => void;
};

export const BatchStockTable = ({
  rows,
  filtered,
  pendingAlertsList,
  blockedBatches,
  available,
  expired,
  pendingAlerts,
  query,
  busy,
  canUpdate,
  canAdjust,
  onQueryChange,
  onResolveAlert,
  onOpenAdjust,
  onOpenTransfer,
  onArchiveBatch,
  onDeleteBatch,
}: Props) => {
  const groupedRows = useMemo<GroupedBatchStock[]>(() => {
    const map = new Map<string, GroupedBatchStock>();

    for (const item of filtered) {
      const key = `${item.batch.product.id}_${item.batch.id}`;
      const availableQty = Math.max(0, item.quantity - item.reservedQuantity);
      const isVitrina =
        item.location.type === "DISPLAY" ||
        item.location.code?.toLowerCase().includes("vitrina") ||
        item.location.name?.toLowerCase().includes("vitrina");

      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          key,
          productId: item.batch.product.id,
          productName: item.batch.product.name,
          productSku: item.batch.product.sku,
          productType: item.batch.product.productType ?? "MEDICINE",
          batchNumber: item.batch.batchNumber,
          expirationDate: item.batch.expirationDate,
          salePrice: Number(item.batch.product.salePrice ?? 0),
          prescriptionType: item.batch.product.prescriptionType ?? "NONE",
          stockVitrina: isVitrina ? availableQty : 0,
          stockBodega: !isVitrina ? availableQty : 0,
          stockTotal: availableQty,
          primaryStockRow: item,
        });
      } else {
        if (isVitrina) {
          existing.stockVitrina += availableQty;
        } else {
          existing.stockBodega += availableQty;
        }
        existing.stockTotal += availableQty;
      }
    }

    return Array.from(map.values());
  }, [filtered]);

  return (
  <>
    <section className="module-v2__kpis">
      <article className="module-kpi">
        <span className="module-kpi__icon module-kpi__icon--green">
          <PackageCheck size={19} />
        </span>
        <div>
          <span>Disponible</span>
          <strong>{available}</strong>
          <small>Unidades</small>
        </div>
      </article>
      <article className="module-kpi">
        <span className="module-kpi__icon module-kpi__icon--blue">
          <Boxes size={19} />
        </span>
        <div>
          <span>Lotes</span>
          <strong>{rows.length}</strong>
          <small>Con stock</small>
        </div>
      </article>
      <article className="module-kpi">
        <span className="module-kpi__icon module-kpi__icon--amber">
          <AlertTriangle size={19} />
        </span>
        <div>
          <span>Alertas</span>
          <strong>{pendingAlerts}</strong>
          <small>Pendientes</small>
        </div>
      </article>
      <article className="module-kpi">
        <span className="module-kpi__icon module-kpi__icon--danger">
          <AlertTriangle size={19} />
        </span>
        <div>
          <span>Vencidos</span>
          <strong>{expired}</strong>
          <small>Lotes</small>
        </div>
      </article>
    </section>

    {pendingAlertsList.length ? (
      <section className="module-panel">
        <div className="module-panel__header">
          <div>
            <span className="module-panel__eyebrow">Seguimiento</span>
            <h2>Alertas pendientes</h2>
          </div>
        </div>
        <ResponsiveTable
          rows={pendingAlertsList}
          getKey={(a) => a.id}
          columns={[
            {
              key: "type",
              header: "Tipo",
              render: (a) => <StatusBadge value={a.type} />,
            },
            {
              key: "product",
              header: "Producto / Lote",
              render: (a) => (
                <div className="cell-stack">
                  <strong>{a.product?.name ?? a.title ?? "Alerta"}</strong>
                  <span>
                    {a.batch?.batchNumber
                      ? `Lote ${a.batch.batchNumber}`
                      : (a.message ?? "—")}
                  </span>
                </div>
              ),
            },
            {
              key: "status",
              header: "Estado",
              render: (a) => <StatusBadge value={a.status} />,
            },
            {
              key: "actions",
              header: "Acciones",
              render: (a) =>
                canUpdate && a.status === "PENDING" ? (
                  <div className="row-actions">
                    <button
                      className="row-action"
                      disabled={busy}
                      onClick={() => onResolveAlert(a.id)}
                    >
                      <CheckCircle2 size={12} /> Resolver
                    </button>
                  </div>
                ) : (
                  <span>—</span>
                ),
            },
          ]}
        />
      </section>
    ) : null}

    {blockedBatches.length ? (
      <section className="module-panel">
        <div className="module-panel__header">
          <div>
            <span className="module-panel__eyebrow">Bajas</span>
            <h2>Lotes bloqueados y vencidos</h2>
          </div>
          <AlertTriangle size={18} />
        </div>
        <div className="table-shell">
          <table className="data-table">
            <thead>
              <tr>
                <th>Producto</th>
                <th>Lote</th>
                <th>Vencimiento</th>
                <th>Estado</th>
                <th>Stock</th>
              </tr>
            </thead>
            <tbody>
              {blockedBatches.map((batch) => (
                <tr key={batch.id}>
                  <td>
                    <div className="cell-stack">
                      <strong>{batch.product.name}</strong>
                      <span>
                        {translateChoiceLabel(
                          batch.product.productType ?? "MEDICINE",
                        )}{" "}
                        · {batch.product.sku}
                      </span>
                    </div>
                  </td>
                  <td>{batch.batchNumber}</td>
                  <td>
                    {new Date(batch.expirationDate).toLocaleDateString("es-CL")}
                  </td>
                  <td>
                    <span className="status-badge status-badge--cancelled">
                      {batch.blockReason?.toLowerCase() ===
                      "medicamento vencido"
                        ? "Medicamento Vencido"
                        : (batch.blockReason ?? "Bloqueado")}
                    </span>
                  </td>
                  <td>
                    {(batch.stocks ?? []).reduce(
                      (sum, stock) => sum + stock.quantity,
                      0,
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    ) : null}

    <section className="module-panel">
      <div className="module-panel__header module-panel__header--filters">
        <div>
          <span className="module-panel__eyebrow">Existencias</span>
          <h2>Inventario disponible</h2>
        </div>
        <label className="module-search">
          <Search size={16} />
          <input
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Producto, SKU, lote..."
          />
        </label>
      </div>
      {groupedRows.length ? (
        <ResponsiveTable
          rows={groupedRows}
          getKey={(r) => r.key}
          columns={[
            {
              key: "product",
              header: "Nombre del Producto",
              render: (r) => (
                <div className="cell-stack">
                  <strong>{r.productName}</strong>
                  <span>
                    {translateChoiceLabel(r.productType)} · {r.productSku}
                  </span>
                </div>
              ),
            },
            {
              key: "batch",
              header: "Número de Lote",
              render: (r) => <strong>{r.batchNumber}</strong>,
            },
            {
              key: "expiry",
              header: "Fecha de Vencimiento",
              render: (r) => (
                <span>
                  {new Date(r.expirationDate).toLocaleDateString("es-CL")}
                </span>
              ),
            },
            {
              key: "stockVitrina",
              header: "Stock Vitrina",
              render: (r) => (
                <span
                  className={`status-badge status-badge--${
                    r.stockVitrina > 0 ? "active" : "closed"
                  }`}
                >
                  {r.stockVitrina} un.
                </span>
              ),
            },
            {
              key: "stockBodega",
              header: "Stock Bodega",
              render: (r) => (
                <span
                  className={`status-badge status-badge--${
                    r.stockBodega > 0 ? "active" : "closed"
                  }`}
                >
                  {r.stockBodega} un.
                </span>
              ),
            },
            {
              key: "price",
              header: "Precio de Venta",
              render: (r) => (
                <strong>
                  {r.salePrice > 0 ? clp.format(r.salePrice) : "—"}
                </strong>
              ),
            },
            {
              key: "condition",
              header: "Condición de Venta",
              render: (r) => (
                <span
                  className={`status-badge status-badge--${
                    r.prescriptionType === "RETAINED"
                      ? "cancelled"
                      : r.prescriptionType === "SIMPLE"
                        ? "pending"
                        : "active"
                  }`}
                >
                  {saleConditionLabel(r.prescriptionType)}
                </span>
              ),
            },
            {
              key: "actions",
              header: "Acciones",
              render: (r) =>
                canAdjust || canUpdate ? (
                  <div className="row-actions">
                    {canAdjust ? (
                      <button
                        className="row-action"
                        onClick={() => onOpenAdjust(r.primaryStockRow)}
                        title="Ajustar / Editar cantidad de existencias"
                      >
                        <SlidersHorizontal size={12} /> Editar
                      </button>
                    ) : null}
                    {canUpdate ? (
                      <button
                        className="row-action"
                        onClick={() => onOpenTransfer(r.primaryStockRow)}
                        title="Transferir entre vitrina y bodega"
                      >
                        <ArrowLeftRight size={12} /> Transferir
                      </button>
                    ) : null}
                    {onArchiveBatch ? (
                      <button
                        className="row-action"
                        onClick={() => onArchiveBatch(r.primaryStockRow)}
                        title="Archivar / Bloquear lote de inventario"
                      >
                        <Archive size={12} /> Archivar
                      </button>
                    ) : null}
                    {onDeleteBatch ? (
                      <button
                        className="row-action row-action--danger"
                        onClick={() => onDeleteBatch(r.primaryStockRow)}
                        title="Eliminar existencias de este lote"
                      >
                        <Trash2 size={12} /> Eliminar
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <span>—</span>
                ),
            },
          ]}
        />
      ) : (
        <div className="module-empty">
          <span className="module-empty__icon">
            <Boxes size={27} />
          </span>
          <strong>Sin stock</strong>
          <p>Las recepciones aparecerán aquí.</p>
        </div>
      )}
    </section>
  </>
  );
};
