import {
  BadgePercent,
  Plus,
  RefreshCcw,
  Search,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PageLoader } from "../components/feedback/PageLoader";
import { ActionModal, type ActionField } from "../components/ui/ActionModal";
import { PageHeader } from "../components/ui/PageHeader";
import { ResponsiveTable } from "../components/ui/ResponsiveTable";
import { StatusBadge } from "../components/ui/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { useResource } from "../hooks/useResource";
import { api, getApiErrorMessage } from "../lib/api";
import { nullable, runApiAction } from "../lib/actionHelpers";
import { translateChoiceLabel } from "../lib/choiceLabels";
import "./agreements.module.css";

type AgreementRule = {
  id: string;
  productId: string | null;
  categoryId: string | null;
  discountPercent: number | string;
  maxCoverageAmount: number | string | null;
  requiresRutValidation: boolean;
  product?: { name: string; sku: string } | null;
  category?: { name: string; code: string } | null;
};

type Agreement = {
  id: string;
  code: string;
  name: string;
  providerType:
    | "PUBLIC_INSURANCE"
    | "ISAPRE"
    | "ARMED_FORCES"
    | "COMPENSATION_FUND"
    | "INSURANCE"
    | "PRIVATE"
    | "OTHER";
  description: string | null;
  maxCoverageAmount: number | string | null;
  monthlyCoverageLimit: number | string | null;
  requiresRutValidation: boolean;
  validFrom: string | null;
  validTo: string | null;
  isActive: boolean;
  productRules: AgreementRule[];
};

type CategoryOption = { id: string; code: string; name: string };
type ProductOption = { id: string; sku: string; name: string };
type RuleDraft = {
  productId: string;
  categoryId: string;
  discountPercent: string;
  maxCoverageAmount: string;
  requiresRutValidation: boolean;
};
type FormValues = Record<string, string | number | boolean>;

const clp = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});

const defaultAgreementValues: FormValues = {
  providerType: "ISAPRE",
  requiresRutValidation: true,
  isActive: false,
};

const toDateInput = (value: string | null) =>
  value ? new Date(value).toISOString().slice(0, 10) : "";

const toRuleDraft = (rule: AgreementRule): RuleDraft => ({
  productId: rule.productId ?? "",
  categoryId: rule.categoryId ?? "",
  discountPercent: String(rule.discountPercent),
  maxCoverageAmount:
    rule.maxCoverageAmount === null ? "" : String(rule.maxCoverageAmount),
  requiresRutValidation: rule.requiresRutValidation,
});

const emptyRule = (): RuleDraft => ({
  productId: "",
  categoryId: "",
  discountPercent: "0",
  maxCoverageAmount: "",
  requiresRutValidation: false,
});

export const AgreementsPage = () => {
  const { hasPermission } = useAuth();
  const canManage = hasPermission("agreements.manage");

  const [q, setQ] = useState("");
  const [providerFilter, setProviderFilter] = useState("ALL");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Agreement | null>(null);
  const [rulesAgreement, setRulesAgreement] = useState<Agreement | null>(null);
  const [ruleDrafts, setRuleDrafts] = useState<RuleDraft[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  const selector = useCallback((p: { items: Agreement[] }) => p.items, []);
  const res = useResource<Agreement[], { items: Agreement[] }>(
    "/agreements?limit=100",
    selector,
  );

  useEffect(() => {
    if (!canManage) return;
    let active = true;
    void Promise.all([
      api.get<{ items: CategoryOption[] }>("/categories?limit=100&active=true"),
      api.get<{ items: ProductOption[] }>("/products?limit=100&active=true"),
    ])
      .then(([categoryResponse, productResponse]) => {
        if (active) {
          setCategories(categoryResponse.data.items ?? []);
          setProducts(productResponse.data.items ?? []);
        }
      })
      .catch((error: unknown) => {
        if (active) setActionError(getApiErrorMessage(error));
      });
    return () => {
      active = false;
    };
  }, [canManage]);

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
    { name: "code", label: "Código", required: true, placeholder: "Ej: CONSALUD" },
    { name: "name", label: "Nombre del convenio", required: true },
    {
      name: "providerType",
      label: "Tipo de institución",
      type: "select",
      required: true,
      options: [
        { value: "PUBLIC_INSURANCE", label: "Previsión pública" },
        { value: "ISAPRE", label: "Isapre" },
        { value: "ARMED_FORCES", label: "FF.AA. y Orden" },
        { value: "COMPENSATION_FUND", label: "Caja de compensación" },
        { value: "INSURANCE", label: "Seguro complementario" },
        { value: "PRIVATE", label: "Particular" },
        { value: "OTHER", label: "Otro" },
      ],
    },
    {
      name: "monthlyCoverageLimit",
      label: "Tope mensual por RUT (CLP)",
      type: "number",
      min: 0,
      step: 1,
      hint: "El POS calcula el saldo del mes calendario y bloquea cobros concurrentes que superen este límite.",
    },
    {
      name: "requiresRutValidation",
      label: "Solicitar RUT para aplicar el convenio",
      type: "checkbox",
      hint: "Valida el formato del RUT; no confirma afiliación ni condiciones de póliza.",
    },
    { name: "validFrom", label: "Vigente desde", type: "date" },
    { name: "validTo", label: "Vigente hasta", type: "date" },
    { name: "description", label: "Descripción", type: "textarea" },
    ...(editing
      ? [
          {
            name: "isActive",
            label: "Convenio disponible en ventas",
            type: "checkbox" as const,
            hint: "Solo se puede activar si tiene al menos una regla configurada.",
          },
        ]
      : []),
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

  const openRules = (item: Agreement) => {
    setRulesAgreement(item);
    setRuleDrafts(item.productRules.map(toRuleDraft));
    setActionError("");
  };

  const handleSubmit = async (values: FormValues) => {
    const payload = {
      code: String(values.code ?? "").trim(),
      name: String(values.name ?? "").trim(),
      providerType: String(values.providerType ?? "ISAPRE"),
      monthlyCoverageLimit: values.monthlyCoverageLimit
        ? Number(values.monthlyCoverageLimit)
        : null,
      requiresRutValidation: Boolean(values.requiresRutValidation),
      validFrom: values.validFrom ? String(values.validFrom) : null,
      validTo: values.validTo ? String(values.validTo) : null,
      description: nullable(values.description),
      ...(editing ? { isActive: Boolean(values.isActive) } : {}),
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
      editing ? "Convenio actualizado" : "Convenio creado inactivo",
    );
  };

  const saveRules = async () => {
    if (!rulesAgreement) return;
    const invalidRule = ruleDrafts.find(
      (rule) =>
        Boolean(rule.productId) === Boolean(rule.categoryId) ||
        !Number.isFinite(Number(rule.discountPercent)) ||
        Number(rule.discountPercent) < 0 ||
        Number(rule.discountPercent) > 20 ||
        (rule.maxCoverageAmount !== "" &&
          (!Number.isFinite(Number(rule.maxCoverageAmount)) ||
            Number(rule.maxCoverageAmount) < 0)),
    );
    if (invalidRule) {
      setActionError("Completa cada regla con un producto o categoría y valores válidos.");
      return;
    }

    await runApiAction(
      () =>
        api.put(`/agreements/${rulesAgreement.id}/rules`, {
          rules: ruleDrafts.map((rule) => ({
            productId: rule.productId || null,
            categoryId: rule.categoryId || null,
            discountPercent: Number(rule.discountPercent),
            maxCoverageAmount:
              rule.maxCoverageAmount === ""
                ? null
                : Number(rule.maxCoverageAmount),
            requiresRutValidation: rule.requiresRutValidation,
          })),
        }),
      setBusy,
      setActionError,
      async () => {
        await res.reload();
      },
      "Reglas guardadas",
    );
  };

  const toggleActive = async (item: Agreement) => {
    try {
      await api.patch(`/agreements/${item.id}`, { isActive: !item.isActive });
      setActionError("");
      await res.reload();
    } catch (err) {
      setActionError(getApiErrorMessage(err));
    }
  };

  const activateAll = async () => {
    await runApiAction(
      () => api.patch("/agreements/activate-all"),
      setBusy,
      setActionError,
      async () => {
        await res.reload();
      },
      "Convenios con reglas activados",
    );
  };

  const removeAgreement = async (item: Agreement) => {
    if (
      !confirm(
        `¿Eliminar definitivamente el convenio "${item.name}"? Esta acción no se puede deshacer. Si tiene ventas o pacientes asociados, deberás desactivarlo para conservar el historial.`,
      )
    ) {
      return;
    }

    await runApiAction(
      () => api.delete(`/agreements/${item.id}`),
      setBusy,
      setActionError,
      async () => res.reload(),
      "Convenio eliminado",
    );
  };

  const initialValues = useMemo(
    () =>
      editing
        ? {
            code: editing.code,
            name: editing.name,
            providerType: editing.providerType,
            monthlyCoverageLimit:
              editing.monthlyCoverageLimit === null
                ? ""
                : Number(editing.monthlyCoverageLimit),
            requiresRutValidation: editing.requiresRutValidation,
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
        title="Convenios de salud y previsión"
        description="Administra instituciones, reglas de descuento por producto o categoría, validación de RUT y topes. Las tasas deben coincidir con condiciones comerciales verificadas por la farmacia."
        actions={
          <div className="module-toolbar-actions">
            <button className="button button--secondary" onClick={() => void res.reload()}>
              <RefreshCcw size={16} />
              Actualizar
            </button>
            {canManage ? (
              <>
                <button
                  className="button button--secondary"
                  disabled={busy}
                  onClick={() => void activateAll()}
                >
                  Activar todos
                </button>
                <button className="button button--primary" onClick={openCreate}>
                  <Plus size={16} />
                  Nuevo convenio
                </button>
              </>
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
            <h2>Instituciones registradas</h2>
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
              <option value="PUBLIC_INSURANCE">Previsión pública</option>
              <option value="ISAPRE">Isapre</option>
              <option value="ARMED_FORCES">FF.AA. y Orden</option>
              <option value="COMPENSATION_FUND">Caja de compensación</option>
              <option value="INSURANCE">Seguro complementario</option>
              <option value="PRIVATE">Particular</option>
              <option value="OTHER">Otro</option>
            </select>
          </div>
        </div>

        <ResponsiveTable
          className="agreements-table"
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
              key: "rules",
              header: "Reglas",
              render: (row) =>
                row.productRules.length ? (
                  <div className="cell-stack agreement-rule-summary">
                    <strong>
                      <BadgePercent size={14} />
                      {row.productRules.length} configurada(s)
                    </strong>
                    <span>
                      {row.productRules
                        .slice(0, 2)
                        .map(
                          (rule) =>
                            `${rule.category?.name ?? rule.product?.name ?? "Destino"} ${Number(rule.discountPercent)}%`,
                        )
                        .join(" · ")}
                    </span>
                  </div>
                ) : (
                  "Sin reglas"
                ),
            },
            {
              key: "rut",
              header: "Validación",
              render: (row) =>
                row.requiresRutValidation ||
                row.productRules.some((rule) => rule.requiresRutValidation)
                  ? "RUT requerido"
                  : "Sin RUT",
            },
            {
              key: "cap",
              header: "Tope mensual",
              render: (row) =>
                row.monthlyCoverageLimit !== null
                  ? clp.format(Number(row.monthlyCoverageLimit))
                  : "Sin tope",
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
                      <div className="agreement-actions">
                        <button
                          className="button button--secondary button--sm"
                          onClick={() => openRules(row)}
                        >
                          Reglas
                        </button>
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
                        <button
                          className="button button--sm agreement-delete-button"
                          onClick={() => void removeAgreement(row)}
                        >
                          <Trash2 size={14} />
                          Eliminar
                        </button>
                      </div>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </section>

      {rulesAgreement ? (
        <section className="module-panel agreement-rules">
          <div className="module-panel__header">
            <div>
              <span className="module-panel__eyebrow">Configuración comercial</span>
              <h2>Reglas de {rulesAgreement.name}</h2>
              <p>
                Una regla puede aplicarse a una categoría o producto. El producto
                específico prevalece sobre la categoría.
              </p>
            </div>
            <button
              className="button button--secondary"
              onClick={() => setRulesAgreement(null)}
            >
              Cerrar
            </button>
          </div>
          <div className="agreement-rule-list">
            {ruleDrafts.map((rule, index) => {
              const targetValue = rule.productId
                ? `product:${rule.productId}`
                : rule.categoryId
                  ? `category:${rule.categoryId}`
                  : "";
              return (
                <div className="agreement-rule-row" key={`rule-${index}`}>
                  <label>
                    <span>Producto o categoría</span>
                    <select
                      value={targetValue}
                      onChange={(event) => {
                        const [kind, id] = event.target.value.split(":");
                        setRuleDrafts((current) =>
                          current.map((item, currentIndex) =>
                            currentIndex !== index
                              ? item
                              : {
                                  ...item,
                                  productId: kind === "product" ? id ?? "" : "",
                                  categoryId:
                                    kind === "category" ? id ?? "" : "",
                                },
                          ),
                        );
                      }}
                    >
                      <option value="">Selecciona un destino</option>
                      <optgroup label="Categorías">
                        {categories.map((categoryOption) => (
                          <option
                            key={categoryOption.id}
                            value={`category:${categoryOption.id}`}
                          >
                            {categoryOption.name}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Productos">
                        {products.map((product) => (
                          <option key={product.id} value={`product:${product.id}`}>
                            {product.name} · {product.sku}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </label>
                  <label>
                    <span>Descuento (%)</span>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      step={0.01}
                      value={rule.discountPercent}
                      onChange={(event) =>
                        setRuleDrafts((current) =>
                          current.map((item, currentIndex) =>
                            currentIndex === index
                              ? { ...item, discountPercent: event.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                  </label>
                  <label>
                    <span>Tope por venta (CLP)</span>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      placeholder="Sin tope"
                      value={rule.maxCoverageAmount}
                      onChange={(event) =>
                        setRuleDrafts((current) =>
                          current.map((item, currentIndex) =>
                            currentIndex === index
                              ? { ...item, maxCoverageAmount: event.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                  </label>
                  <label className="agreement-rule-rut">
                    <input
                      type="checkbox"
                      checked={rule.requiresRutValidation}
                      onChange={(event) =>
                        setRuleDrafts((current) =>
                          current.map((item, currentIndex) =>
                            currentIndex === index
                              ? {
                                  ...item,
                                  requiresRutValidation: event.target.checked,
                                }
                              : item,
                          ),
                        )
                      }
                    />
                    Requiere RUT
                  </label>
                  <button
                    className="button button--sm agreement-delete-button"
                    aria-label="Eliminar regla"
                    onClick={() =>
                      setRuleDrafts((current) =>
                        current.filter((_, currentIndex) => currentIndex !== index),
                      )
                    }
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              );
            })}
            {!ruleDrafts.length ? (
              <p className="agreement-rules-empty">
                No hay reglas. El convenio debe permanecer inactivo hasta
                configurar y verificar al menos una.
              </p>
            ) : null}
          </div>
          <div className="agreement-rule-actions">
            <button
              className="button button--secondary"
              onClick={() => setRuleDrafts((current) => [...current, emptyRule()])}
            >
              <Plus size={15} />
              Agregar regla
            </button>
            <button
              className="button button--primary"
              disabled={busy}
              onClick={() => void saveRules()}
            >
              Guardar reglas
            </button>
          </div>
        </section>
      ) : null}

      <ActionModal
        open={open}
        title={editing ? "Editar convenio" : "Nuevo convenio de salud"}
        description={
          editing
            ? undefined
            : "El convenio se crea inactivo. Configura reglas y verifica sus condiciones antes de habilitarlo en el POS."
        }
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
