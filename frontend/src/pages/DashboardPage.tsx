import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CircleDollarSign,
  PackageSearch,
  PackageX,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  TriangleAlert,
  WalletCards,
} from "lucide-react";
import { useCallback } from "react";
import { Link } from "react-router-dom";

import { PageLoader } from "../components/feedback/PageLoader";
import { useAuth } from "../context/AuthContext";
import { useResource } from "../hooks/useResource";
import { translateChoiceLabel } from "../lib/choiceLabels";
import { saleConditionLabel } from "../lib/saleConditions";

type DashboardData = {
  today: {
    sales: number;
    revenue: number;
    retainedSales: number;
  };
  counters: {
    activeProducts: number;
    lowStock: number;
    expiringBatches: number;
    expiredBatches: number;
    openCashSessions: number;
    pendingAlerts: number;
  };
  lowStock: Array<{
    id: string;
    sku: string;
    name: string;
    productType: string;
    prescriptionType: string;
    minimumStock: number;
    stock: number;
  }>;
  byCategory?: Array<{
    categoryId: string;
    categoryName: string;
    units: number;
    revenue: number;
  }>;
  topProducts?: Array<{
    productId: string;
    sku: string;
    name: string;
    categoryName: string;
    units: number;
    revenue: number;
  }>;
};

const clp = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});

export const DashboardPage = () => {
  const { hasPermission } = useAuth();

  const selector = useCallback(
    (payload: { dashboard: DashboardData }) => payload.dashboard,
    [],
  );

  const {
    data: dashboard,
    loading,
    error,
    reload,
  } = useResource<DashboardData, { dashboard: DashboardData }>(
    "/reports/dashboard",
    selector,
  );

  if (loading) {
    return <PageLoader />;
  }

  if (error || !dashboard) {
    return (
      <div className="module-v2">
        <div className="alert alert--error">
          {error || "No fue posible cargar el panel."}
        </div>
        <button className="button button--secondary" onClick={() => void reload()}>
          <RefreshCw size={17} />
          Reintentar
        </button>
      </div>
    );
  }

  const { today, counters, lowStock, byCategory = [], topProducts = [] } = dashboard;

  const alerts: Array<{
    key: string;
    label: string;
    value: number;
    hint: string;
    icon: typeof AlertTriangle;
    to: string;
    permission: string;
  }> = [
    {
      key: "expired",
      label: "Lotes vencidos",
      value: counters.expiredBatches,
      hint: "Bloqueados y dados de baja automáticamente",
      icon: PackageX,
      to: "/inventory",
      permission: "inventory.read",
    },
    {
      key: "expiring",
      label: "Por vencer (30 días)",
      value: counters.expiringBatches,
      hint: "Prioriza su venta por FEFO",
      icon: TriangleAlert,
      to: "/inventory",
      permission: "inventory.read",
    },
    {
      key: "lowStock",
      label: "Stock bajo",
      value: counters.lowStock,
      hint: "Productos bajo el mínimo definido",
      icon: Boxes,
      to: "/products",
      permission: "products.read",
    },
    {
      key: "alerts",
      label: "Alertas pendientes",
      value: counters.pendingAlerts,
      hint: "Requieren revisión del equipo",
      icon: AlertTriangle,
      to: "/inventory",
      permission: "inventory.read",
    },
  ].filter((item) => hasPermission(item.permission));

  return (
    <div className="module-v2">
      <header className="page-header">
        <div>
          <span className="page-header__eyebrow">General</span>
          <h1>Panel de control</h1>
          <p>
            Resumen comercial del día, condición de venta y estado del
            inventario.
          </p>
        </div>
        <div className="page-header__actions">
          <button
            className="button button--secondary"
            onClick={() => void reload()}
          >
            <RefreshCw size={17} />
            Actualizar
          </button>
        </div>
      </header>

      <section className="module-v2__kpis">
        <article className="module-kpi">
          <span className="module-kpi__icon module-kpi__icon--green">
            <ReceiptText size={19} />
          </span>
          <div>
            <span>Ventas de hoy</span>
            <strong>{today.sales}</strong>
            <small>Transacciones completadas</small>
          </div>
        </article>
        <article className="module-kpi">
          <span className="module-kpi__icon module-kpi__icon--blue">
            <CircleDollarSign size={19} />
          </span>
          <div>
            <span>Ingresos de hoy</span>
            <strong>{clp.format(today.revenue)}</strong>
            <small>Venta bruta</small>
          </div>
        </article>
        <article className="module-kpi">
          <span className="module-kpi__icon module-kpi__icon--violet">
            <ShieldCheck size={19} />
          </span>
          <div>
            <span>Con receta retenida</span>
            <strong>{today.retainedSales}</strong>
            <small>Ventas de hoy validadas</small>
          </div>
        </article>
        <article className="module-kpi">
          <span className="module-kpi__icon module-kpi__icon--amber">
            <ShoppingBag size={19} />
          </span>
          <div>
            <span>Productos activos</span>
            <strong>{counters.activeProducts}</strong>
            <small>Disponibles en el POS</small>
          </div>
        </article>
      </section>

      <section className="module-v2__kpis">
        <article className="module-kpi">
          <span className="module-kpi__icon module-kpi__icon--green">
            <WalletCards size={19} />
          </span>
          <div>
            <span>Cajas abiertas</span>
            <strong>{counters.openCashSessions}</strong>
            <small>Sesiones en curso</small>
          </div>
        </article>
        <article className="module-kpi">
          <span className="module-kpi__icon module-kpi__icon--amber">
            <Boxes size={19} />
          </span>
          <div>
            <span>Stock bajo</span>
            <strong>{counters.lowStock}</strong>
            <small>Bajo el mínimo</small>
          </div>
        </article>
        <article className="module-kpi">
          <span className="module-kpi__icon module-kpi__icon--blue">
            <TriangleAlert size={19} />
          </span>
          <div>
            <span>Próximos a vencer</span>
            <strong>{counters.expiringBatches}</strong>
            <small>Dentro de 30 días</small>
          </div>
        </article>
        <article className="module-kpi">
          <span className="module-kpi__icon module-kpi__icon--violet">
            <PackageX size={19} />
          </span>
          <div>
            <span>Lotes vencidos</span>
            <strong>{counters.expiredBatches}</strong>
            <small>Bloqueados y en merma</small>
          </div>
        </article>
      </section>

      <section className="module-panel">
        <div className="module-panel__header">
          <div>
            <span className="module-panel__eyebrow">Atención</span>
            <h2>Alertas operativas</h2>
          </div>
          <AlertTriangle size={18} />
        </div>
        {alerts.length ? (
          <div
            style={{
              display: "grid",
              gap: 10,
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              padding: "0 16px 18px",
            }}
          >
            {alerts.map((alert) => {
              const Icon = alert.icon;
              return (
                <Link
                  to={alert.to}
                  key={alert.key}
                  style={{
                    display: "flex",
                    gap: 10,
                    alignItems: "flex-start",
                    padding: "12px 14px",
                    border: "1px solid #e6ece9",
                    borderRadius: 12,
                    background: "#fbfdfc",
                    color: "inherit",
                    textDecoration: "none",
                  }}
                >
                  <Icon size={18} />
                  <div style={{ display: "grid", gap: 2 }}>
                    <span style={{ fontSize: "0.68rem", color: "#6b7a74" }}>
                      {alert.label}
                    </span>
                    <strong style={{ fontSize: "1.05rem" }}>{alert.value}</strong>
                    <span style={{ fontSize: "0.64rem", color: "#88958f" }}>
                      {alert.hint}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="module-empty">
            <span className="module-empty__icon">
              <ShieldCheck size={27} />
            </span>
            <strong>Sin alertas para tu rol</strong>
            <p>No hay módulos de inventario habilitados para tu perfil.</p>
          </div>
        )}
      </section>

      {hasPermission("products.read") ? (
        <section className="module-panel">
          <div className="module-panel__header">
            <div>
              <span className="module-panel__eyebrow">Inventario</span>
              <h2>Productos con stock bajo</h2>
            </div>
            <Link className="button button--secondary" to="/products">
              Ver catálogo
              <ArrowRight size={16} />
            </Link>
          </div>
          {lowStock.length ? (
            <div className="table-shell">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>Tipo de producto</th>
                    <th>Condición de venta</th>
                    <th>Stock</th>
                    <th>Mínimo</th>
                  </tr>
                </thead>
                <tbody>
                  {lowStock.map((product) => (
                    <tr key={product.id}>
                      <td>
                        <div className="cell-stack">
                          <strong>{product.name}</strong>
                          <span>{product.sku}</span>
                        </div>
                      </td>
                      <td>{translateChoiceLabel(product.productType)}</td>
                      <td>{saleConditionLabel(product.prescriptionType)}</td>
                      <td>
                        <strong>{product.stock}</strong>
                      </td>
                      <td>{product.minimumStock}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="module-empty">
              <span className="module-empty__icon">
                <PackageSearch size={27} />
              </span>
              <strong>Stock saludable</strong>
              <p>Ningún producto está bajo su stock mínimo.</p>
            </div>
          )}
        </section>
      ) : null}

      <div style={{ display: "grid", gap: "1rem", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))" }}>
        <section className="module-panel">
          <div className="module-panel__header">
            <div>
              <span className="module-panel__eyebrow">Últimos 30 días</span>
              <h2>Indicadores por categoría</h2>
            </div>
          </div>
          {byCategory.length ? (
            <div className="table-shell">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Categoría</th>
                    <th>Unidades</th>
                    <th>Ingresos</th>
                  </tr>
                </thead>
                <tbody>
                  {byCategory.map((cat) => (
                    <tr key={cat.categoryId}>
                      <td><strong>{cat.categoryName}</strong></td>
                      <td>{cat.units}</td>
                      <td>{clp.format(cat.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="module-empty">
              <p>Sin ventas completadas en los últimos 30 días.</p>
            </div>
          )}
        </section>

        <section className="module-panel">
          <div className="module-panel__header">
            <div>
              <span className="module-panel__eyebrow">Últimos 30 días</span>
              <h2>Productos más vendidos</h2>
            </div>
          </div>
          {topProducts.length ? (
            <div className="table-shell">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>Categoría</th>
                    <th>Unidades</th>
                    <th>Ingresos</th>
                  </tr>
                </thead>
                <tbody>
                  {topProducts.map((prod) => (
                    <tr key={prod.productId}>
                      <td>
                        <div className="cell-stack">
                          <strong>{prod.name}</strong>
                          <span>{prod.sku}</span>
                        </div>
                      </td>
                      <td>{prod.categoryName}</td>
                      <td>{prod.units}</td>
                      <td>{clp.format(prod.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="module-empty">
              <p>Sin ventas completadas en los últimos 30 días.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
