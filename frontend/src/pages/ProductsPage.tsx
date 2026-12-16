import { Boxes, PackageSearch, Plus, RefreshCcw, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActionModal, type ActionField } from "../components/ui/ActionModal";
import { PageLoader } from "../components/feedback/PageLoader";
import { PageHeader } from "../components/ui/PageHeader";
import { ResponsiveTable } from "../components/ui/ResponsiveTable";
import { StatusBadge } from "../components/ui/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { useResource } from "../hooks/useResource";
import { api } from "../lib/api";
import { numeric, runApiAction } from "../lib/actionHelpers";
import { translateChoiceLabel } from "../lib/choiceLabels";
import {
  SALE_CONDITIONS,
  saleConditionLabel,
} from "../lib/saleConditions";

type Product = {
  id: string;
  sku: string;
  name: string;
  productType: string;
  categoryId: string;
  category: { id: string; code: string; name: string };
  prescriptionType: string;
  controlledCategory?: string;
  salePrice: number | string;
  isActive: boolean;
  _count?: {
    batches: number;
    purchaseOrderDetails: number;
    saleItems: number;
    inventoryMovements: number;
    controlledRecords: number;
    prescriptionItems: number;
  };
};

type Category = {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
};

type StockRow = {
  quantity: number | string;
  reservedQuantity: number | string;
  location?: {
    code?: string;
    name?: string;
    type?: string;
    isActive?: boolean;
  } | null;
  batch?: {
    expirationDate?: string | Date | null;
    isBlocked?: boolean;
    product?: { id: string } | null;
  } | null;
};

type ProductStock = {
  vitrina: number;
  bodega: number;
  total: number;
};

type FormValues = Record<string, string | number | boolean>;

const clp = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});

const normalize = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const conditionHelp: Record<string, string> = {
  NONE: "Venta libre: no se exige receta.",
  SIMPLE:
    "El cliente presenta la receta y se la lleva de vuelta. Queda registrada en la venta.",
  RETAINED:
    "Exige autorización del Químico Farmacéutico o Administrador al vender. No se solicita folio.",
};

const PRODUCT_TYPES = [
  "MEDICINE",
  "MEDICAL_DEVICE",
  "HYGIENE",
  "PERSONAL_CARE",
  "SUPPLEMENT",
  "DERMOCOSMETIC",
  "OTHER",
] as const;

const AGREEMENT_MEDICINE_CATEGORY_CODES = new Set([
  "CONVENIO_GENERICO",
  "CONVENIO_MARCA",
]);

const defaultProductInitialValues = {
  productType: "MEDICINE",
  prescriptionType: "NONE",
  controlledCategory: "NONE",
  salePrice: "",
  isActive: true,
};

export const ProductsPage = () => {
  const { hasPermission } = useAuth();
  const canCreate = hasPermission("products.create");
  const canUpdate = hasPermission("products.update");
  const canDelete = hasPermission("products.delete");

  const [query, setQuery] = useState("");
  const [conditionFilter, setConditionFilter] = useState("ALL");
  const [productOpen, setProductOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const productSelector = useCallback(
    (payload: { items: Product[] }) => payload.items,
    [],
  );
  const categorySelector = useCallback(
    (payload: { items: Category[] }) => payload.items,
    [],
  );
  const stockSelector = useCallback(
    (payload: { items: StockRow[] }) => payload.items,
    [],
  );

  const productsRes = useResource<Product[], { items: Product[] }>(
    "/products?limit=100",
    productSelector,
  );
  const categoriesRes = useResource<Category[], { items: Category[] }>(
    "/categories?limit=100&active=true",
    categorySelector,
  );
  const stockRes = useResource<StockRow[], { items: StockRow[] }>(
    "/inventory/stock?limit=100",
    stockSelector,
  );

  const products = useMemo(() => productsRes.data ?? [], [productsRes.data]);
  const categories = useMemo(
    () => categoriesRes.data ?? [],
    [categoriesRes.data],
  );
  const stockRows = useMemo(() => stockRes.data ?? [], [stockRes.data]);
  const productFields = useMemo<ActionField[]>(
    () => [
      {
        name: "name",
        label: "Nombre del producto",
        required: true,
        minLength: 2,
        maxLength: 180,
        example: "Termómetro digital",
        hint: "Escribe el nombre tal como aparece en el envase.",
      },
      {
        name: "productType",
        label: "Tipo de producto",
        type: "select",
        required: true,
        options: PRODUCT_TYPES.map((value) => ({
          value,
          label: translateChoiceLabel(value),
        })),
        hint: "Clasificación general del producto.",
      },
      {
        name: "categoryId",
        label: "Categoría",
        type: "select",
        required: true,
        emptyOptionsHint: "No hay categorías activas. Activa una categoría para continuar.",
        options: categories.map((category) => ({
          value: category.id,
          label: category.name,
        })),
        hint: "Para aplicar convenios, clasifica los medicamentos como Genéricos y bioequivalentes o Medicamentos de marca.",
        validate: (value, values) => {
          if (values.productType !== "MEDICINE") return null;
          const category = categories.find(
            (item) => item.id === String(value ?? ""),
          );
          return category &&
            AGREEMENT_MEDICINE_CATEGORY_CODES.has(category.code)
            ? null
            : "Elige Genéricos y bioequivalentes o Medicamentos de marca.";
        },
      },
      {
        name: "salePrice",
        label: "Precio de venta",
        type: "number",
        min: 0,
        required: true,
        example: "1990",
        hint: "Precio final en pesos, con IVA incluido.",
      },
      {
        name: "prescriptionType",
        label: "Condición de venta",
        type: "select",
        required: true,
        options: SALE_CONDITIONS.map((value) => ({
          value,
          label: saleConditionLabel(value),
        })),
        optionHelp: conditionHelp,
        hint: "Selecciona la condición que corresponde oficialmente al producto.",
      },
      {
        name: "controlledCategory",
        label: "Clasificación de controlado",
        type: "select",
        options: [
          { value: "NONE", label: "No aplica" },
          { value: "PSYCHOTROPIC", label: "Psicotrópico" },
          { value: "NARCOTIC", label: "Estupefaciente" },
        ],
        showIf: (values) => values.prescriptionType === "RETAINED",
        hint: "Clasificación regulatoria para libro digital de controlados.",
      },
      {
        name: "isActive",
        label: "Producto activo",
        type: "checkbox",
        hint: "Desmarca para ocultarlo del POS sin eliminarlo.",
        advanced: true,
      },
    ],
    [categories],
  );

  const stockByProduct = useMemo(() => {
    const map = new Map<string, ProductStock>();

    for (const row of stockRows) {
      const productId = row.batch?.product?.id;
      if (!productId || row.batch?.isBlocked) continue;

      if (
        row.batch?.expirationDate &&
        new Date(row.batch.expirationDate).getTime() <= now
      ) {
        continue;
      }

      if (
        !row.location ||
        row.location.isActive === false ||
        row.location.type === "QUARANTINE"
      ) {
        continue;
      }

      const available = Math.max(
        0,
        Number(row.quantity) - Number(row.reservedQuantity),
      );
      if (available <= 0) continue;

      const isDisplay =
        row.location.type === "DISPLAY" ||
        row.location.code?.toLowerCase().includes("vitrina") ||
        row.location.name?.toLowerCase().includes("vitrina");

      const current = map.get(productId) ?? {
        vitrina: 0,
        bodega: 0,
        total: 0,
      };
      if (isDisplay) current.vitrina += available;
      else current.bodega += available;
      current.total += available;
      map.set(productId, current);
    }

    return map;
  }, [now, stockRows]);

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    return products.filter((product) => {
      if (
        conditionFilter !== "ALL" &&
        product.prescriptionType !== conditionFilter
      ) {
        return false;
      }
      if (!q) return true;
      return normalize(
        [
          product.name,
          product.sku,
          product.productType,
          product.category.name,
        ].join(" "),
      ).includes(q);
    });
  }, [products, query, conditionFilter]);

  const openNewProduct = () => {
    setEditing(null);
    setActionError("");
    setProductOpen(true);
  };

  const openEditProduct = (product: Product) => {
    setEditing(product);
    setActionError("");
    setProductOpen(true);
  };

  const closeProduct = () => {
    setProductOpen(false);
    setEditing(null);
    setActionError("");
  };

  const submitProduct = async (values: FormValues) => {
    const payload = {
      name: String(values.name).trim(),
      productType: String(values.productType),
      categoryId: String(values.categoryId ?? ""),
      prescriptionType: String(values.prescriptionType),
      controlledCategory:
        String(values.prescriptionType) === "RETAINED"
          ? String(values.controlledCategory ?? "NONE")
          : "NONE",
      salePrice: numeric(values.salePrice),
      isActive: Boolean(values.isActive),
    };

    await runApiAction(
      () =>
        editing
          ? api.patch(`/products/${editing.id}`, payload)
          : api.post("/products", payload),
      setBusy,
      setActionError,
      async () => {
        await Promise.all([productsRes.reload(), stockRes.reload()]);
        closeProduct();
      },
      editing ? "Producto actualizado" : "Producto creado",
    );
  };

  const deleteProduct = async (product: Product) => {
    const counts = product._count;
    const relatedSummary = counts
      ? [
          `${counts.batches} lotes`,
          `${counts.inventoryMovements} movimientos de inventario`,
          `${counts.saleItems} líneas de venta`,
          `${counts.purchaseOrderDetails} líneas de compra`,
        ].join(", ")
      : "el stock y el historial asociado";

    if (
      !confirm(
        `¿Eliminar definitivamente "${product.name}"?\n\nSe eliminarán también ${relatedSummary} y las ventas de un solo producto asociadas. Esta acción no se puede deshacer.\n\nLos registros de recetas/controlados se protegen y pueden impedir la eliminación. Las ventas con otros productos o documentos tributarios emitidos también se conservarán y bloquearán esta operación.`,
      )
    ) {
      return;
    }

    await runApiAction(
      () => api.delete(`/products/${product.id}`),
      setBusy,
      setActionError,
      async () => {
        await Promise.all([productsRes.reload(), stockRes.reload()]);
      },
      "Producto eliminado",
    );
  };

  const toggleArchiveProduct = async (product: Product) => {
    const nextState = !product.isActive;
    const actionName = nextState ? "reactivar" : "archivar";
    if (
      !confirm(
        `¿Deseas ${actionName} el producto "${product.name}"? ${
          nextState
            ? "Volverá a estar visible y disponible para venta en el POS."
            : "Se archivará y ocultará del catálogo activo sin borrar sus datos."
        }`,
      )
    ) {
      return;
    }

    await runApiAction(
      () =>
        api.patch(`/products/${product.id}`, { isActive: nextState }),
      setBusy,
      setActionError,
      () => productsRes.reload(),
      `Producto ${nextState ? "reactivado" : "archivado"} con éxito`,
    );
  };

  const loadError =
    productsRes.error ||
    categoriesRes.error ||
    stockRes.error;

  return (
    <div className="module-v2">
      <PageHeader
        eyebrow="Catálogo"
        title="Productos"
        description="Clasifica cada producto por tipo y categoría; administra precio y condición de venta. El lote, vencimiento y stock se gestionan en inventario."
        actions={
          <div className="module-toolbar-actions">
            <button
              className="button button--secondary"
              onClick={() => {
                setActionError("");
                void productsRes.reload();
                void categoriesRes.reload();
                void stockRes.reload();
              }}
            >
              <RefreshCcw size={17} />
              Actualizar
            </button>
            {canCreate ? (
              <button
                className="button button--primary"
                onClick={openNewProduct}
                disabled={categoriesRes.loading || categories.length === 0}
                title={
                  categoriesRes.loading
                    ? "Cargando categorías"
                    : categories.length === 0
                      ? "No hay categorías activas"
                      : undefined
                }
              >
                <Plus size={17} />
                Nuevo producto
              </button>
            ) : null}
          </div>
        }
      />

      {productsRes.loading ? <PageLoader /> : null}
      {loadError ? (
        <div className="alert alert--error">{loadError}</div>
      ) : null}
      {actionError ? (
        <div className="alert alert--error" role="alert">
          <span>{actionError}</span>
          <button
            className="button button--secondary button--sm"
            type="button"
            onClick={() => setActionError("")}
          >
            Cerrar
          </button>
        </div>
      ) : null}

      {!productsRes.loading ? (
        <>
          <section className="module-v2__kpis">
            <article className="module-kpi">
              <span className="module-kpi__icon module-kpi__icon--green">
                <Boxes size={19} />
              </span>
              <div>
                <span>Productos</span>
                <strong>{products.length}</strong>
                <small>Registrados</small>
              </div>
            </article>
            <article className="module-kpi">
              <span className="module-kpi__icon module-kpi__icon--blue">
                <PackageSearch size={19} />
              </span>
              <div>
                <span>Sin receta</span>
                <strong>
                  {products.filter((p) => p.prescriptionType === "NONE").length}
                </strong>
                <small>Venta libre</small>
              </div>
            </article>
            <article className="module-kpi">
              <span className="module-kpi__icon module-kpi__icon--amber">
                <PackageSearch size={19} />
              </span>
              <div>
                <span>Receta simple</span>
                <strong>
                  {
                    products.filter((p) => p.prescriptionType === "SIMPLE")
                      .length
                  }
                </strong>
                <small>Se muestra</small>
              </div>
            </article>
            <article className="module-kpi">
              <span className="module-kpi__icon module-kpi__icon--violet">
                <PackageSearch size={19} />
              </span>
              <div>
                <span>Receta retenida</span>
                <strong>
                  {
                    products.filter((p) => p.prescriptionType === "RETAINED")
                      .length
                  }
                </strong>
                <small>Requiere autorización</small>
              </div>
            </article>
          </section>

          <section className="module-panel">
            <div className="module-panel__header module-panel__header--filters">
              <div>
                <span className="module-panel__eyebrow">Catálogo</span>
                <h2>Productos registrados</h2>
              </div>
              <div className="module-filters">
                <label className="module-search">
                  <Search size={16} />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Buscar nombre, tipo o categoría..."
                  />
                </label>
                <select
                  className="module-select"
                  value={conditionFilter}
                  onChange={(event) => setConditionFilter(event.target.value)}
                >
                  <option value="ALL">Toda condición</option>
                  {SALE_CONDITIONS.map((value) => (
                    <option value={value} key={value}>
                      {saleConditionLabel(value)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filtered.length ? (
              <ResponsiveTable
                rows={filtered}
                getKey={(product) => product.id}
                columns={[
                  {
                    key: "product",
                    header: "Producto",
                    render: (product) => (
                      <div className="cell-stack">
                        <strong>{product.name}</strong>
                        <span>
                          {product.category.name} · {product.sku}
                        </span>
                      </div>
                    ),
                  },
                  {
                    key: "productType",
                    header: "Tipo de producto",
                    render: (product) =>
                      translateChoiceLabel(product.productType),
                  },
                  {
                    key: "condition",
                    header: "Condición de Venta",
                    render: (product) => (
                      <span
                        className={`status-badge status-badge--${
                          product.prescriptionType === "RETAINED"
                            ? "cancelled"
                            : product.prescriptionType === "SIMPLE"
                              ? "pending"
                              : "active"
                        }`}
                      >
                        {saleConditionLabel(product.prescriptionType)}
                      </span>
                    ),
                  },
                  {
                    key: "price",
                    header: "Precio de Venta",
                    render: (product) => clp.format(Number(product.salePrice)),
                  },
                  {
                    key: "stockVitrina",
                    header: "Stock Vitrina",
                    render: (product) =>
                      `${stockByProduct.get(product.id)?.vitrina ?? 0} un.`,
                  },
                  {
                    key: "stockBodega",
                    header: "Stock Bodega",
                    render: (product) =>
                      `${stockByProduct.get(product.id)?.bodega ?? 0} un.`,
                  },
                  {
                    key: "status",
                    header: "Estado",
                    render: (product) => (
                      <StatusBadge
                        value={product.isActive ? "ACTIVE" : "INACTIVE"}
                      />
                    ),
                  },
                  {
                    key: "actions",
                    header: "Acciones",
                    render: (product) =>
                      canUpdate || canDelete ? (
                        <div className="row-actions">
                          {canUpdate ? (
                            <button
                              className="row-action"
                              onClick={() => openEditProduct(product)}
                            >
                              Editar
                            </button>
                          ) : null}
                          {canUpdate ? (
                            <button
                              className="row-action"
                              onClick={() => void toggleArchiveProduct(product)}
                              title={
                                product.isActive
                                  ? "Archivar / Desactivar producto"
                                  : "Reactivar producto"
                              }
                            >
                              {product.isActive ? "Archivar" : "Reactivar"}
                            </button>
                          ) : null}
                          {canDelete ? (
                            <button
                              className="row-action row-action--danger"
                              onClick={() => void deleteProduct(product)}
                              title={
                                product._count &&
                                Object.values(product._count).some(
                                  (count) => count > 0,
                                )
                                  ? "Eliminar definitivamente este producto y sus registros asociados"
                                  : "Eliminar producto"
                              }
                            >
                              Eliminar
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
                <strong>Sin productos</strong>
                <p>Crea el primer producto del catálogo.</p>
              </div>
            )}
          </section>
        </>
      ) : null}

      <ActionModal
        open={productOpen}
        title={editing ? "Editar producto" : "Nuevo producto"}
        description={
          editing
            ? "Actualiza el nombre, tipo, categoría, precio y condición de venta."
            : "Registra el producto y clasifícalo por tipo y categoría."
        }
        fields={productFields}
        initialValues={
          editing
            ? {
                ...editing,
                categoryId: editing.categoryId ?? editing.category?.id,
              }
            : {
                ...defaultProductInitialValues,
              }
        }
        advancedOpenByDefault={Boolean(editing)}
        busy={busy}
        error={actionError}
        confirmLabel={editing ? "Guardar cambios" : "Crear producto"}
        onClose={closeProduct}
        onSubmit={submitProduct}
      />
    </div>
  );
};
