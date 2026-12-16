import {
  AlertOctagon,
  Barcode,
  CheckCircle2,
  FileText,
  Pill,
  Plus,
  Search,
  ShieldCheck,
} from "lucide-react";
import {
  type SaleCondition,
} from "../../lib/saleConditions";
import { translateChoiceLabel } from "../../lib/choiceLabels";
import "./pos.module.css";

export type PosProduct = {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  salePrice: string | number;
  /** Condición de venta obligatoria registrada en el producto. */
  prescriptionType: SaleCondition;
  productType: string;
  isActive: boolean;
  category?: { id: string; name: string } | null;
};

type Props = {
  query: string;
  category: string;
  categories: string[];
  prescriptionFilter: string;
  products: PosProduct[];
  stockByProduct: Map<string, number>;
  loading: boolean;
  onQueryChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onPrescriptionFilterChange: (value: string) => void;
  onReload: () => void;
  onAddProduct: (product: PosProduct) => void;
};

const clp = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});

export const PosProductSearch = ({
  query,
  category,
  categories,
  prescriptionFilter,
  products,
  stockByProduct,
  loading,
  onQueryChange,
  onCategoryChange,
  onPrescriptionFilterChange,
  onReload,
  onAddProduct,
}: Props) => (
  <div className="pos-v2__catalog">
    <div className="pos-v2__toolbar">
      {/* BARRA DE FILTRO POR TIPO DE VENTA / ESTILO DE RECETA */}
      <div className="pos-prescription-filter">
        <span className="pos-prescription-filter__label">Estilo de receta:</span>
        <div className="pos-prescription-filter__chips">
          <button
            type="button"
            className={`pos-prescription-chip pos-prescription-chip--all ${
              prescriptionFilter === "ALL" ? "pos-prescription-chip--active" : ""
            }`}
            onClick={() => onPrescriptionFilterChange("ALL")}
          >
            Todos
          </button>
          <button
            type="button"
            className={`pos-prescription-chip pos-prescription-chip--free ${
              prescriptionFilter === "NONE" ? "pos-prescription-chip--active" : ""
            }`}
            onClick={() => onPrescriptionFilterChange("NONE")}
          >
            <CheckCircle2 size={13} />
            Sin receta (Venta libre)
          </button>
          <button
            type="button"
            className={`pos-prescription-chip pos-prescription-chip--simple ${
              prescriptionFilter === "SIMPLE" ? "pos-prescription-chip--active" : ""
            }`}
            onClick={() => onPrescriptionFilterChange("SIMPLE")}
          >
            <FileText size={13} />
            Con receta simple
          </button>
          <button
            type="button"
            className={`pos-prescription-chip pos-prescription-chip--retained ${
              prescriptionFilter === "RETAINED" ? "pos-prescription-chip--active" : ""
            }`}
            onClick={() => onPrescriptionFilterChange("RETAINED")}
          >
            <AlertOctagon size={13} />
            Con receta retenida
          </button>
        </div>
      </div>

      <div className="pos-v2__search">
        <Search size={18} />
        <input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Buscar producto, SKU o código de barras..."
        />
        <span className="pos-v2__search-code">
          <Barcode size={18} />
        </span>
      </div>

      <div className="pos-v2__category-scroll">
        {categories.map((item) => (
          <button
            key={item}
            className={`pos-v2__category ${
              category === item ? "pos-v2__category--active" : ""
            }`}
            onClick={() => onCategoryChange(item)}
          >
            {item === "TODAS" ? "Todos" : item}
          </button>
        ))}
      </div>
    </div>

    <div className="pos-v2__catalog-heading">
      <div>
        <h2>Productos para la venta</h2>
        <span>
          {products.length} producto(s) encontrado(s)
          {prescriptionFilter !== "ALL"
            ? ` · Filtrado: ${
                prescriptionFilter === "RETAINED"
                  ? "Receta Retenida"
                  : prescriptionFilter === "SIMPLE"
                    ? "Receta Simple"
                    : "Sin Receta"
              }`
            : ""}
        </span>
      </div>
      <button className="pos-v2__reload" onClick={onReload}>
        Actualizar catálogo
      </button>
    </div>

    {loading ? (
      <div className="pos-v2__loading">Cargando productos...</div>
    ) : products.length === 0 ? (
      <div className="pos-v2__empty">
        <Pill size={36} style={{ color: "#9ca3af" }} />
        <strong>No se encontraron productos</strong>
        <span>Prueba cambiando los filtros de categoría o tipo de receta.</span>
      </div>
    ) : (
      <div className="pos-v2__products">
        {products.map((product) => {
          const stock = stockByProduct.get(product.id) ?? 0;
          const isRetained = product.prescriptionType === "RETAINED";
          const isSimple = product.prescriptionType === "SIMPLE";

          return (
            <article
              className={`pos-product ${
                isRetained
                  ? "pos-product--retained"
                  : isSimple
                    ? "pos-product--simple"
                    : "pos-product--free"
              } ${stock <= 0 ? "pos-product--out" : ""}`}
              key={product.id}
            >
              <div className="pos-product__top">
                <div
                  className={`pos-product__icon ${
                    isRetained
                      ? "pos-product__icon--retained"
                      : isSimple
                        ? "pos-product__icon--simple"
                        : "pos-product__icon--free"
                  }`}
                >
                  {isRetained ? (
                    <AlertOctagon size={20} />
                  ) : isSimple ? (
                    <FileText size={20} />
                  ) : (
                    <Pill size={20} />
                  )}
                </div>

                <div className="pos-product__badges">
                  {isRetained ? (
                    <span className="pos-product__badge pos-product__badge--controlled">
                      ⛔ RECETA RETENIDA
                    </span>
                  ) : isSimple ? (
                    <span className="pos-product__badge pos-product__badge--rx">
                      📋 RECETA SIMPLE
                    </span>
                  ) : (
                    <span className="pos-product__badge pos-product__badge--free">
                      ✅ VENTA LIBRE
                    </span>
                  )}
                </div>
              </div>

              <div className="pos-product__body">
                <span className="pos-product__category">
                  {translateChoiceLabel(product.productType)} ·{" "}
                  {product.category?.name ?? "Sin categoría"}
                </span>
                <h3>{product.name}</h3>
                <small>{product.sku}</small>

                {isRetained ? (
                  <div className="pos-product__tagline pos-product__tagline--retained">
                    ⚠️ SÍ O SÍ con receta retenida
                  </div>
                ) : isSimple ? (
                  <div className="pos-product__tagline pos-product__tagline--simple">
                    Exige exhibir receta médica
                  </div>
                ) : (
                  <div className="pos-product__tagline pos-product__tagline--free">
                    Sin receta médica
                  </div>
                )}
              </div>

              <div className="pos-product__meta">
                <div>
                  <span>Stock</span>
                  <strong className={stock <= 0 ? "pos-product__stock--out" : ""}>
                    {stock} u.
                  </strong>
                </div>
                <strong className="pos-product__price">
                  {clp.format(Number(product.salePrice))}
                </strong>
              </div>

              <button
                className={`pos-product__add ${
                  isRetained
                    ? "pos-product__add--retained"
                    : isSimple
                      ? "pos-product__add--simple"
                      : "pos-product__add--free"
                }`}
                disabled={stock <= 0}
                onClick={() => onAddProduct(product)}
                title={
                  isRetained
                    ? "Requiere solicitar y retener receta médica"
                    : isSimple
                      ? "Requiere verificar receta médica"
                      : "Agregar venta libre"
                }
              >
                {isRetained ? (
                  <>
                    <ShieldCheck size={15} />
                    {stock <= 0 ? "Sin stock" : "Solicitar receta y agregar"}
                  </>
                ) : isSimple ? (
                  <>
                    <Plus size={15} />
                    {stock <= 0 ? "Sin stock" : "Con receta · Agregar"}
                  </>
                ) : (
                  <>
                    <Plus size={15} />
                    {stock <= 0 ? "Sin stock" : "Agregar"}
                  </>
                )}
              </button>
            </article>
          );
        })}
      </div>
    )}
  </div>
);
