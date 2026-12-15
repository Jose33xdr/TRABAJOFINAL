import { BadgePercent, Plus, RefreshCcw, Search } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { PageLoader } from "../components/feedback/PageLoader";
import { ReferenceAgreementSimulator } from "../components/agreements/ReferenceAgreementSimulator";
import { ActionModal, type ActionField } from "../components/ui/ActionModal";
import { PageHeader } from "../components/ui/PageHeader";
import { ResponsiveTable } from "../components/ui/ResponsiveTable";
import { StatusBadge } from "../components/ui/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { useResource } from "../hooks/useResource";
import { api, getApiErrorMessage } from "../lib/api";
import { nullable, runApiAction } from "../lib/actionHelpers";
import { translateChoiceLabel } from "../lib/choiceLabels";

type Agreement = {
  id: string;
  code: string;
  name: string;
  providerType: "ISAPRE" | "INSURANCE" | "OTHER";
  description: string | null;
  discountPercent: number | string;
  maxCoverageAmount: number | string | null;
  validFrom: string | null;
  validTo: string | null;
  isActive: boolean;
};

type FormValues = Record<string, string | number | boolean>;

const clp = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});

const defaultAgreementValues: FormValues = {
  providerType: "ISAPRE",
  discountPercent: 10,
  isActive: true,
};

const toDateInput = (value: string | null) =>
  value ? new Date(value).toISOString().slice(0, 10) : "";

export const AgreementsPage = () => {
  const { hasPermission } = useAuth();
  const canManage = hasPermission("agreements.manage");

  const [q, setQ] = useState("");
  const [providerFilter, setProviderFilter] = useState("ALL");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Agreement | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  const selector = useCallback((p: { items: Agreement[] }) => p.items, []);
  const res = useResource<Agreement[], { items: Agreement[] }>(
    "/agreements?limit=100",
    selector,
  );

  const rows = useMemo(() => res.data ?? [], [res.data]);

  const filtered = useMemo(
    () =>
      rows.filter(
        (r) =>
          (providerFilter === "ALL" || r.providerType === providerFilter) &&
          (!q ||
            `${r.code} ${r.name} ${r.description ?? ""}`
              .toLowerCase()
              .includes(q.toLowerCase())),
      ),
    [rows, providerFilter, q],
  );

  const fields: ActionField[] = [
    { name: "code", label: "Código", required: true, placeholder: "Ej: CONSALUD-15" },
    { name: "name", label: "Nombre del convenio", required: true },
    {
      name: "providerType",
      label: "Tipo de institución",
      type: "select",
      required: true,
      options: [
        { value: "ISAPRE", label: "Isapre" },
        { value: "INSURANCE", label: "Seguro complementario" },
        { value: "OTHER", label: "Otro" },
      ],
    },
    {
      name: "discountPercent",
      label: "Descuento (%)",
      type: "number",
      required: true,
    },
    {
      name: "maxCoverageAmount",
      label: "Tope máximo de cobertura (CLP)",
      type: "number",
      placeholder: "Opcional (sin tope si se deja vacío)",
    },
    { name: "validFrom", label: "Vigente desde", type: "date" },
    { name: "validTo", label: "Vigente hasta", type: "date" },
    { name: "description", label: "Descripción", type: "textarea" },
    { name: "isActive", label: "Convenio activo", type: "checkbox" },
  ];

  const openCreate = () => {
    setEditing(null);
    setActionError("");
    setOpen(true);
  };

  const openEdit = (item: Agreement) => {
    setEditing(item);
    setActionError("");
    setOpen(true);
  };

  const handleSubmit = async (values: FormValues) => {
    const payload = {
      code: String(values.code ?? "").trim(),
      name: String(values.name ?? "").trim(),
      providerType: String(values.providerType ?? "ISAPRE"),
      discountPercent: Number(values.discountPercent ?? 0),
      maxCoverageAmount: values.maxCoverageAmount
        ? Number(values.maxCoverageAmount)
        : null,
      validFrom: values.validFrom ? String(values.validFrom) : null,
      validTo: values.validTo ? String(values.validTo) : null,
      description: nullable(values.description),
      isActive: Boolean(values.isActive),
    };

    await runApiAction(
      () =>
        editing
          ? api.patch(`/agreements/${editing.id}`, payload)
          : api.post("/agreements", payload),
      setBusy,
      setActionError,
      async () => {
        setOpen(false);
        setEditing(null);
        await res.reload();
      },
      editing ? "Convenio actualizado" : "Convenio creado",
    );
  };

  const toggleActive = async (item: Agreement) => {
    try {
      await api.patch(`/agreements/${item.id}`, { isActive: !item.isActive });
      await res.reload();
    } catch (err) {
      setActionError(getApiErrorMessage(err));
    }
  };

  const initialValues = useMemo(
    () =>
      editing
        ? {
            code: editing.code,
            name: editing.name,
            providerType: editing.providerType,
            discountPercent: Number(editing.discountPercent),
            maxCoverageAmount:
              editing.maxCoverageAmount !== null
                ? Number(editing.maxCoverageAmount)
                : "",
            validFrom: toDateInput(editing.validFrom),
            validTo: toDateInput(editing.validTo),
            description: editing.description ?? "",
            isActive: editing.isActive,
          }
        : defaultAgreementValues,
    [editing],
  );

  if (res.loading && !res.data) return <PageLoader />;

  return (
    <div className="module-v2">
      <PageHeader
        eyebrow="Gestión Comercial"
        title="Convenios con Isapres y Seguros"
        description="Administra convenios propios y consulta una simulación educativa que no afecta el POS."
        actions={
          <div className="module-toolbar-actions">
            <button className="button button--secondary" onClick={() => void res.reload()}>
              <RefreshCcw size={16} />
              Actualizar
            </button>
            {canManage ? (
              <button className="button button--primary" onClick={openCreate}>
                <Plus size={16} />
                Nuevo convenio
              </button>
            ) : null}
          </div>
        }
      />

      {res.error || actionError ? (
        <div className="alert alert--error">{res.error || actionError}</div>
      ) : null}

      <section className="module-panel">
        <div className="module-panel__header module-panel__header--filters">
          <div>
            <span className="module-panel__eyebrow">Convenios</span>
            <h2>Convenios registrados</h2>
          </div>
          <div className="module-filters">
            <label className="module-search">
              <Search size={16} />
              <input
                placeholder="Buscar por código o nombre..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
            <select
              className="module-select"
              value={providerFilter}
              onChange={(e) => setProviderFilter(e.target.value)}
            >
              <option value="ALL">Todas las instituciones</option>
              <option value="ISAPRE">Isapre</option>
              <option value="INSURANCE">Seguro complementario</option>
              <option value="OTHER">Otro</option>
            </select>
          </div>
        </div>

        <ResponsiveTable
          rows={filtered}
          getKey={(row) => row.id}
          columns={[
            {
              key: "name",
              header: "Convenio",
              render: (row) => (
                <div className="cell-stack">
                  <strong>{row.name}</strong>
                  <span>{row.code}</span>
                </div>
              ),
            },
            {
              key: "type",
              header: "Institución",
              render: (row) => translateChoiceLabel(row.providerType),
            },
            {
              key: "discount",
              header: "Descuento",
              render: (row) => (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <BadgePercent size={15} />
                  {Number(row.discountPercent)}%
                </span>
              ),
            },
            {
              key: "cap",
              header: "Tope cobertura",
              render: (row) =>
                row.maxCoverageAmount !== null
                  ? clp.format(Number(row.maxCoverageAmount))
                  : "Sin tope",
            },
            {
              key: "validity",
              header: "Vigencia",
              render: (row) => {
                const from = row.validFrom
                  ? new Date(row.validFrom).toLocaleDateString("es-CL")
                  : "—";
                const to = row.validTo
                  ? new Date(row.validTo).toLocaleDateString("es-CL")
                  : "Indefinida";
                return `${from} a ${to}`;
              },
            },
            {
              key: "status",
              header: "Estado",
              render: (row) => (
                <StatusBadge value={row.isActive ? "ACTIVE" : "INACTIVE"} />
              ),
            },
            ...(canManage
              ? [
                  {
                    key: "actions",
                    header: "Acciones",
                    render: (row: Agreement) => (
                      <div className="table-actions">
                        <button
                          className="button button--secondary button--sm"
                          onClick={() => openEdit(row)}
                        >
                          Editar
                        </button>
                        <button
                          className="button button--secondary button--sm"
                          onClick={() => void toggleActive(row)}
                        >
                          {row.isActive ? "Desactivar" : "Activar"}
                        </button>
                      </div>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </section>

      <ReferenceAgreementSimulator />

      <ActionModal
        open={open}
        title={editing ? "Editar convenio" : "Nuevo convenio de salud"}
        fields={fields}
        initialValues={initialValues}
        busy={busy}
        error={actionError}
        onClose={() => {
          setOpen(false);
          setEditing(null);
        }}
        onSubmit={handleSubmit}
      />
    </div>
  );
};
