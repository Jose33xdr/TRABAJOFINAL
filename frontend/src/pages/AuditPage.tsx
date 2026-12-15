import { RefreshCcw, Search, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { api, getApiErrorMessage } from "../lib/api";
import { translateChoiceLabel } from "../lib/choiceLabels";
import { PageHeader } from "../components/ui/PageHeader";
import { PageLoader } from "../components/feedback/PageLoader";
import { ResponsiveTable } from "../components/ui/ResponsiveTable";

type AuditUser = {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  role?: { code: string; name: string } | null;
};

type AuditRow = {
  id: string;
  action: string;
  module: string;
  entity: string | null;
  entityId: string | null;
  description: string | null;
  ipAddress: string | null;
  createdAt: string;
  user: AuditUser | null;
};

type AuditMeta = {
  page: number;
  limit: number;
  total: number;
  pages: number;
};

type AuditResponse = {
  items: AuditRow[];
  meta: AuditMeta;
};

type AuditOptions = {
  modules: string[];
  actions: string[];
  users: AuditUser[];
};

const ACTION_LABELS: Record<string, string> = {
  CREATE: "Creación",
  READ: "Lectura",
  UPDATE: "Actualización",
  DELETE: "Eliminación",
  LOGIN: "Inicio de sesión",
  LOGOUT: "Cierre de sesión",
  LOGIN_FAILED: "Inicio de sesión fallido",
  EXPORT: "Exportación",
  PRINT: "Impresión",
  APPROVE: "Aprobación",
  CANCEL: "Anulación",
  OTHER: "Otro",
};

const actionLabel = (value: string) =>
  ACTION_LABELS[value] ?? translateChoiceLabel(value);

const actionTone = (value: string) => {
  switch (value) {
    case "DELETE":
    case "CANCEL":
    case "LOGIN_FAILED":
      return "cancelled";
    case "CREATE":
    case "APPROVE":
      return "active";
    case "UPDATE":
    case "LOGIN":
    case "LOGOUT":
      return "pending";
    default:
      return "closed";
  }
};

const formatDateTime = (value: string) =>
  new Date(value).toLocaleString("es-CL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

const emptyOptions: AuditOptions = { modules: [], actions: [], users: [] };

const PAGE_SIZE = 30;

export const AuditPage = () => {
  const { hasPermission } = useAuth();
  const canRead = hasPermission("audit.read");

  const [module, setModule] = useState("ALL");
  const [action, setAction] = useState("ALL");
  const [userId, setUserId] = useState("ALL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");

  const [page, setPage] = useState(1);
  const [reloadToken, setReloadToken] = useState(0);
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [meta, setMeta] = useState<AuditMeta | null>(null);
  const [options, setOptions] = useState<AuditOptions>(emptyOptions);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!canRead) return;

    let active = true;

    api
      .get<AuditOptions>("/reports/audit/options")
      .then((response) => {
        if (active) setOptions(response.data);
      })
      .catch(() => {
        // Los filtros quedan vacíos si aún no hay registros.
      });

    return () => {
      active = false;
    };
  }, [canRead]);

  const buildQuery = useCallback(() => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("limit", String(PAGE_SIZE));
    if (module !== "ALL") params.set("module", module);
    if (action !== "ALL") params.set("action", action);
    if (userId !== "ALL") params.set("userId", userId);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (appliedSearch) params.set("search", appliedSearch);

    return params.toString();
  }, [action, appliedSearch, from, module, page, to, userId]);

  useEffect(() => {
    if (!canRead) return;

    let active = true;
    const query = buildQuery();

    api
      .get<AuditResponse>(`/reports/audit?${query}`)
      .then((response) => {
        if (!active) return;
        setRows(response.data.items ?? []);
        setMeta(response.data.meta ?? null);
        setError("");
        setLoading(false);
      })
      .catch((requestError: unknown) => {
        if (!active) return;
        setError(getApiErrorMessage(requestError));
        setRows([]);
        setMeta(null);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [buildQuery, canRead, reloadToken]);

  const refresh = () => {
    setLoading(true);
    setReloadToken((value) => value + 1);
  };

  const resetFilters = () => {
    setModule("ALL");
    setAction("ALL");
    setUserId("ALL");
    setFrom("");
    setTo("");
    setSearch("");
    setAppliedSearch("");
    setPage(1);
  };

  const submitSearch = () => {
    setAppliedSearch(search.trim());
    setPage(1);
  };

  const users = useMemo(() => options.users ?? [], [options.users]);
  const totalPages = meta?.pages ?? 1;

  return (
    <div className="module-v2">
      <PageHeader
        eyebrow="Auditoría"
        title="Bitácora de auditoría"
        description="Registro inmutable de accesos y operaciones. Solo lectura."
        actions={
          <div className="module-toolbar-actions">
            <button
              className="button button--secondary"
              onClick={resetFilters}
            >
              Limpiar filtros
            </button>
            <button
              className="button button--primary"
              onClick={refresh}
              disabled={loading}
            >
              <RefreshCcw size={17} />
              Actualizar
            </button>
          </div>
        }
      />

      {!canRead ? (
        <div className="alert alert--error">
          Tu rol no tiene permiso para consultar la auditoría.
        </div>
      ) : null}

      {error ? <div className="alert alert--error">{error}</div> : null}

      <section className="module-panel">
        <div className="module-panel__header module-panel__header--filters">
          <div>
            <span className="module-panel__eyebrow">Filtros</span>
            <h2>Consultar registros</h2>
          </div>
          <div className="module-filters" style={{ flexWrap: "wrap", gap: 10 }}>
            <label className="module-search">
              <Search size={16} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") submitSearch();
                }}
                placeholder="Descripción, entidad o usuario..."
              />
            </label>
            <select
              className="module-select"
              value={module}
              onChange={(event) => {
                setModule(event.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">Todo módulo</option>
              {options.modules.map((item) => (
                <option value={item} key={item}>
                  {item}
                </option>
              ))}
            </select>
            <select
              className="module-select"
              value={action}
              onChange={(event) => {
                setAction(event.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">Toda acción</option>
              {(options.actions.length
                ? options.actions
                : Object.keys(ACTION_LABELS)
              ).map((item) => (
                <option value={item} key={item}>
                  {actionLabel(item)}
                </option>
              ))}
            </select>
            <select
              className="module-select"
              value={userId}
              onChange={(event) => {
                setUserId(event.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">Todo usuario</option>
              {users.map((user) => (
                <option value={user.id} key={user.id}>
                  {`${user.firstName} ${user.lastName}`.trim() || user.username}
                  {user.role?.code ? ` (${user.role.code})` : ""}
                </option>
              ))}
            </select>
            <label className="module-select" style={{ display: "grid", gap: 2 }}>
              <span style={{ fontSize: "0.62rem", color: "#6b7a74" }}>Desde</span>
              <input
                type="date"
                value={from}
                onChange={(event) => {
                  setFrom(event.target.value);
                  setPage(1);
                }}
              />
            </label>
            <label className="module-select" style={{ display: "grid", gap: 2 }}>
              <span style={{ fontSize: "0.62rem", color: "#6b7a74" }}>Hasta</span>
              <input
                type="date"
                value={to}
                onChange={(event) => {
                  setTo(event.target.value);
                  setPage(1);
                }}
              />
            </label>
          </div>
        </div>

        {loading ? (
          <PageLoader />
        ) : rows.length ? (
          <>
            <ResponsiveTable
              rows={rows}
              getKey={(row) => row.id}
              columns={[
                {
                  key: "date",
                  header: "Fecha y hora",
                  render: (row) => (
                    <div className="cell-stack">
                      <strong>{formatDateTime(row.createdAt)}</strong>
                      <span>{row.ipAddress ? `IP ${row.ipAddress}` : "—"}</span>
                    </div>
                  ),
                },
                {
                  key: "user",
                  header: "Usuario",
                  render: (row) =>
                    row.user ? (
                      <div className="cell-stack">
                        <strong>
                          {`${row.user.firstName} ${row.user.lastName}`.trim() ||
                            row.user.username}
                        </strong>
                        <span>
                          {row.user.username}
                          {row.user.role ? ` · ${row.user.role.name}` : ""}
                        </span>
                      </div>
                    ) : (
                      <span>Sistema</span>
                    ),
                },
                {
                  key: "module",
                  header: "Módulo",
                  render: (row) => (
                    <div className="cell-stack">
                      <strong>{row.module}</strong>
                      <span>{row.entity ?? "—"}</span>
                    </div>
                  ),
                },
                {
                  key: "action",
                  header: "Acción",
                  render: (row) => (
                    <span
                      className={`status-badge status-badge--${actionTone(
                        row.action,
                      )}`}
                    >
                      {actionLabel(row.action)}
                    </span>
                  ),
                },
                {
                  key: "description",
                  header: "Detalle",
                  render: (row) => (
                    <div className="cell-stack">
                      <span>{row.description ?? "—"}</span>
                      {row.entityId ? (
                        <span style={{ fontSize: "0.6rem", color: "#88958f" }}>
                          ID: {row.entityId}
                        </span>
                      ) : null}
                    </div>
                  ),
                },
              ]}
            />

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                padding: "12px 16px",
                fontSize: "0.72rem",
                color: "#5b6a64",
              }}
            >
              <span>
                {meta
                  ? `${meta.total} registro(s) · página ${meta.page} de ${meta.pages}`
                  : `${rows.length} registro(s)`}
              </span>
              <div className="row-actions">
                <button
                  className="row-action"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                >
                  Anterior
                </button>
                <button
                  className="row-action"
                  disabled={page >= totalPages}
                  onClick={() =>
                    setPage((current) => Math.min(totalPages, current + 1))
                  }
                >
                  Siguiente
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="module-empty">
            <span className="module-empty__icon">
              <ShieldCheck size={27} />
            </span>
            <strong>Sin registros</strong>
            <p>No hay eventos de auditoría con los filtros seleccionados.</p>
          </div>
        )}
      </section>
    </div>
  );
};
