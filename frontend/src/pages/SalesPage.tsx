import {
  CircleDollarSign,
  Plus,
  ReceiptText,
  RefreshCcw,
  Search,
  ShoppingBag,
} from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ActionModal, type ActionField } from "../components/ui/ActionModal";
import { PageLoader } from "../components/feedback/PageLoader";
import { PageHeader } from "../components/ui/PageHeader";
import { ResponsiveTable } from "../components/ui/ResponsiveTable";
import { StatusBadge } from "../components/ui/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { useResource } from "../hooks/useResource";
import { api } from "../lib/api";
import { translateChoiceLabel } from "../lib/choiceLabels";
import { runApiAction } from "../lib/actionHelpers";
import {
  SALE_CONDITIONS,
  saleConditionLabel,
} from "../lib/saleConditions";

type SaleItem = {
  saleCondition: string;
  quantity: number;
  product: { productType: string };
};

type Sale = {
  id: string;
  code: string;
  saleDate: string;
  totalAmount: number | string;
  status: string;
  hasRetainedItems: boolean;
  seller: { username: string };
  validatedBy: { username: string } | null;
  customerRut: string | null;
  customerBusinessName: string | null;
  taxDocument?: {
    id: string;
    type: string;
    folio: string | null;
    status: string;
  } | null;
  items: SaleItem[];
};
type SalesResponse = { items: Sale[] };
type SaleActionValues = Record<string, string | number | boolean>;

const emptySales: Sale[] = [];
const clp = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});
const norm = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const isToday = (value: string) => {
  const date = new Date(value);
  const today = new Date();
  return date.toDateString() === today.toDateString();
};

const cancelFields: ActionField[] = [
  {
    name: "reason",
    label: "Motivo de anulación",
    type: "textarea",
    required: true,
    hint: "La anulación devuelve el stock y agrega movimientos compensatorios al registro interno y a caja.",
  },
];

const saleConditions = (sale: Sale) =>
  [...new Set(sale.items.map((item) => item.saleCondition))]
    .map((condition) => saleConditionLabel(condition))
    .join(" / ");
const saleProductTypes = (sale: Sale) =>
  [
    ...new Set(
      sale.items.map((item) =>
        translateChoiceLabel(item.product.productType),
      ),
    ),
  ].join(" / ");

export const SalesPage = () => {
  const { hasPermission } = useAuth();
  const canCancelSale = hasPermission("sales.cancel");

  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("ALL");
  const [condition, setCondition] = useState("ALL");
  const [selected, setSelected] = useState<Sale | null>(null);
  const [modal, setModal] = useState<"cancel" | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  const selector = useCallback(
    (payload: SalesResponse) => payload.items,
    [],
  );
  const resource = useResource<Sale[], SalesResponse>(
    "/sales?limit=100",
    selector,
  );
  const rows = resource.data ?? emptySales;
  const filtered = useMemo(
    () =>
      rows.filter(
        (sale) =>
          (status === "ALL" || sale.status === status) &&
          (condition === "ALL" ||
            sale.items.some((item) => item.saleCondition === condition)) &&
          (!query ||
            norm(
              [
                sale.code,
                sale.seller?.username ?? "",
                sale.customerRut ?? "",
                sale.customerBusinessName ?? "",
              ].join(" "),
            ).includes(norm(query))),
      ),
    [rows, query, status, condition],
  );
  const todaysSales = useMemo(
    () =>
      rows.filter(
        (sale) => sale.status === "COMPLETED" && isToday(sale.saleDate),
      ),
    [rows],
  );
  const todaysTotal = useMemo(
    () =>
      todaysSales.reduce((sum, sale) => sum + Number(sale.totalAmount), 0),
    [todaysSales],
  );
  const averageTicket = todaysSales.length
    ? todaysTotal / todaysSales.length
    : 0;
  const retainedToday = todaysSales.filter(
    (sale) => sale.hasRetainedItems,
  ).length;

  const close = () => {
    setModal(null);
    setSelected(null);
    setActionError("");
  };

  const submit = async (values: SaleActionValues) => {
    if (!selected || !modal) return;

    const reason = String(values.reason ?? "").trim();

    const action = () =>
      api.post(`/sales/${selected.id}/cancel`, { reason });

    await runApiAction(action, setBusy, setActionError, async () => {
      await resource.reload();
      close();
    });
  };

  return (
    <div className="module-v2">
      <PageHeader
        eyebrow="Operación"
        title="Ventas"
        description="Historial de transacciones: condición de venta, documento, vendedor y validador."
        actions={
          <div className="module-toolbar-actions">
            <button
              className="button button--secondary"
              onClick={() => void resource.reload()}
            >
              <RefreshCcw size={17} />
              Actualizar
            </button>
            <Link to="/pos" className="button button--primary">
              <Plus size={17} />
              Nueva venta (POS)
            </Link>
          </div>
        }
      />
      {resource.loading ? <PageLoader /> : null}
      {resource.error || actionError ? (
        <div className="alert alert--error">
          {resource.error || actionError}
        </div>
      ) : null}
      {!resource.loading ? (
        <>
          <section className="module-v2__kpis">
            <article className="module-kpi">
              <span className="module-kpi__icon module-kpi__icon--green">
                <ReceiptText size={19} />
              </span>
              <div>
                <span>Ventas hoy</span>
                <strong>{todaysSales.length}</strong>
                <small>Transacciones</small>
              </div>
            </article>
            <article className="module-kpi">
              <span className="module-kpi__icon module-kpi__icon--blue">
                <CircleDollarSign size={19} />
              </span>
              <div>
                <span>Total hoy</span>
                <strong>{clp.format(todaysTotal)}</strong>
                <small>Venta bruta</small>
              </div>
            </article>
            <article className="module-kpi">
              <span className="module-kpi__icon module-kpi__icon--amber">
                <ShoppingBag size={19} />
              </span>
              <div>
                <span>Ticket promedio</span>
                <strong>{clp.format(averageTicket)}</strong>
                <small>Hoy</small>
              </div>
            </article>
            <article className="module-kpi">
              <span className="module-kpi__icon module-kpi__icon--violet">
                <ReceiptText size={19} />
              </span>
              <div>
                <span>Con receta retenida</span>
                <strong>{retainedToday}</strong>
                <small>Ventas de hoy</small>
              </div>
            </article>
          </section>

          <section className="module-panel">
            <div className="module-panel__header module-panel__header--filters">
              <div>
                <span className="module-panel__eyebrow">Historial</span>
                <h2>Transacciones</h2>
              </div>
              <div className="module-filters">
                <label className="module-search">
                  <Search size={16} />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Venta, vendedor o RUT..."
                  />
                </label>
                <select
                  className="module-select"
                  value={condition}
                  onChange={(event) => setCondition(event.target.value)}
                >
                  <option value="ALL">Toda condición</option>
                  {SALE_CONDITIONS.map((value) => (
                    <option value={value} key={value}>
                      {saleConditionLabel(value)}
                    </option>
                  ))}
                </select>
                <select
                  className="module-select"
                  value={status}
                  onChange={(event) => setStatus(event.target.value)}
                >
                  <option value="ALL">Todos</option>
                  {["DRAFT", "COMPLETED", "CANCELLED", "REFUNDED"].map(
                    (value) => (
                      <option value={value} key={value}>
                        {translateChoiceLabel(value)}
                      </option>
                    ),
                  )}
                </select>
              </div>
            </div>
            {filtered.length ? (
              <ResponsiveTable
                rows={filtered}
                getKey={(sale) => sale.id}
                columns={[
                  {
                    key: "code",
                    header: "Venta",
                    render: (sale) => (
                      <div className="cell-stack">
                        <strong>{sale.code}</strong>
                        <span>
                          {new Date(sale.saleDate).toLocaleString("es-CL")}
                        </span>
                      </div>
                    ),
                  },
                  {
                    key: "productType",
                    header: "Tipo de producto",
                    render: (sale) => saleProductTypes(sale) || "—",
                  },
                  {
                    key: "condition",
                    header: "Condición",
                    render: (sale) => (
                      <div className="cell-stack">
                        <strong>{saleConditions(sale)}</strong>
                        {sale.validatedBy ? (
                          <span>Valida: {sale.validatedBy.username}</span>
                        ) : null}
                      </div>
                    ),
                  },
                  {
                    key: "document",
                    header: "Documento",
                    render: (sale) => (
                      <div className="cell-stack">
                        <strong>
                          {sale.taxDocument?.type === "INVOICE"
                            ? "Factura"
                            : "Boleta"}
                        </strong>
                        <span>
                          {sale.taxDocument?.folio
                            ? `Folio ${sale.taxDocument.folio}`
                            : sale.taxDocument?.status
                              ? translateChoiceLabel(sale.taxDocument.status)
                              : "—"}
                        </span>
                      </div>
                    ),
                  },
                  {
                    key: "seller",
                    header: "Vendedor",
                    render: (sale) => sale.seller.username,
                  },
                  {
                    key: "total",
                    header: "Total",
                    render: (sale) => clp.format(Number(sale.totalAmount)),
                  },
                  {
                    key: "status",
                    header: "Estado",
                    render: (sale) => <StatusBadge value={sale.status} />,
                  },
                  {
                    key: "actions",
                    header: "Acciones",
                    render: (sale) => {
                      const canCancel =
                        sale.status === "COMPLETED" && canCancelSale;

                      return (
                        canCancel ? (
                          <div className="row-actions">
                            <button
                              className="row-action row-action--danger"
                              onClick={() => {
                                setSelected(sale);
                                setModal("cancel");
                              }}
                              title="Anular venta y reponer stock"
                            >
                              Anular
                            </button>
                          </div>
                        ) : (
                          <span>—</span>
                        )
                      );
                    },
                  },
                ]}
              />
            ) : (
              <div className="module-empty">
                <span className="module-empty__icon">
                  <ReceiptText size={27} />
                </span>
                <strong>Sin ventas</strong>
                <p>Las ventas realizadas en el POS aparecerán aquí.</p>
              </div>
            )}
          </section>
        </>
      ) : null}
      <ActionModal
        open={modal === "cancel"}
        title="Anular venta"
        description="La venta queda anulada, se devuelve el stock y se agrega un movimiento compensatorio al registro interno."
        fields={cancelFields}
        busy={busy}
        error={actionError}
        confirmLabel="Anular"
        onClose={close}
        onSubmit={submit}
      />
    </div>
  );
};
