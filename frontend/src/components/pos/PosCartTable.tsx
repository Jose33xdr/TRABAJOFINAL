import {
  AlertOctagon,
  ChevronRight,
  FileText,
  Minus,
  Pill,
  Plus,
  ReceiptText,
  ShoppingCart,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  type SaleCondition,
} from "../../lib/saleConditions";
import { translateChoiceLabel } from "../../lib/choiceLabels";
import type { PosProduct } from "./PosProductSearch";
import "./pos.module.css";

export type PosValidator = {
  password: string;
};

export type PosCartItem = {
  product: PosProduct;
  quantity: number;
  discountAmount: number;
  manualDiscountAmount: number;
  stock: number;
  maxQuantity: number;
  /** Condición de venta confirmada por el cajero. */
  saleCondition: SaleCondition;
  /** Contraseña del usuario autorizado que inició la sesión actual. */
  validator: PosValidator | null;
};

export type PosAgreementOption = {
  id: string;
  code: string;
  name: string;
  requiresRutValidation: boolean;
  monthlyCoverageLimit: number | string | null;
  productRules: Array<{ requiresRutValidation: boolean }>;
};

type Props = {
  cart: PosCartItem[];
  units: number;
  total: number;
  agreementDiscount: number;
  monthlyRemaining: number | null;
  quoteLoading: boolean;
  quoteError: string;
  quoteReady: boolean;
  requiresAgreementRut: boolean;
  customerRut: string;
  hasOpenCash: boolean;
  agreements: PosAgreementOption[];
  selectedAgreementId: string;
  onCustomerRutChange: (rut: string) => void;
  onAgreementChange: (agreementId: string) => void;
  onUpdateQuantity: (productId: string, quantity: number) => void;
  onUpdateDiscount: (productId: string, discountAmount: number) => void;
  onRemoveItem: (productId: string) => void;
  onEditCondition: (item: PosCartItem) => void;
  onOpenCheckout: () => void;
};

const clp = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});

export const PosCartTable = ({
  cart,
  units,
  total,
  agreementDiscount,
  monthlyRemaining,
  quoteLoading,
  quoteError,
  quoteReady,
  requiresAgreementRut,
  customerRut,
  hasOpenCash,
  agreements,
  selectedAgreementId,
  onCustomerRutChange,
  onAgreementChange,
  onUpdateQuantity,
  onUpdateDiscount,
  onRemoveItem,
  onEditCondition,
  onOpenCheckout,
}: Props) => {
  const hasRetained = cart.some((item) => item.saleCondition === "RETAINED");
  const hasSimple = cart.some((item) => item.saleCondition === "SIMPLE");

  return (
    <aside
      className={`pos-v2__cart ${
        hasRetained
          ? "pos-v2__cart--retained"
          : hasSimple
            ? "pos-v2__cart--simple"
            : cart.length > 0
              ? "pos-v2__cart--free"
              : ""
      }`}
    >
      <div className="pos-v2__cart-header">
        <div>
          <span className="pos-v2__eyebrow">
            {hasRetained
              ? "🔴 Venta Retenida"
              : hasSimple
                ? "🟡 Venta con Receta"
                : cart.length > 0
                  ? "🟢 Venta Libre"
                  : "Venta actual"}
          </span>
          <h2>Resumen de Venta</h2>
        </div>
        <div className="pos-v2__cart-count">
          <ShoppingCart size={16} />
          <span>{units} u.</span>
        </div>
      </div>

      {hasRetained ? (
        <div className="pos-v2__cart-alert pos-v2__cart-alert--retained">
          <AlertOctagon size={16} />
          <span>
            <strong>Receta retenida en venta:</strong> exige retención de receta física y clave de autorización.
          </span>
        </div>
      ) : hasSimple ? (
        <div className="pos-v2__cart-alert pos-v2__cart-alert--simple">
          <FileText size={16} />
          <span>
            <strong>Receta médica requerida:</strong> verifique la receta antes de despachar.
          </span>
        </div>
      ) : null}

      <label className="pos-cart-item__discount">
        <span>Beneficio aplicado al total de la venta</span>
        <select
          value={selectedAgreementId}
          onChange={(event) => onAgreementChange(event.target.value)}
        >
          <option value="">Sin convenio</option>
          {agreements.map((agreement) => (
            <option key={agreement.id} value={agreement.id}>
              {agreement.name} · {agreement.productRules.length} regla(s)
            </option>
          ))}
        </select>
      </label>
      {selectedAgreementId && requiresAgreementRut ? (
        <label className="pos-agreement-rut">
          <span>RUT del cliente para este convenio</span>
          <input
            type="text"
            value={customerRut}
            onChange={(event) => onCustomerRutChange(event.target.value)}
            placeholder="12345678-5"
            autoComplete="off"
          />
          <small>Se verifica el formato del RUT, no la afiliación institucional.</small>
        </label>
      ) : null}
      {selectedAgreementId ? (
        <p className="pos-cart-item__agreement-note">
          El descuento se calcula por producto o categoría después de los
          descuentos manuales.{" "}
          {quoteLoading
            ? "Calculando el beneficio..."
            : monthlyRemaining !== null
              ? `Saldo mensual disponible antes de esta venta: ${clp.format(monthlyRemaining)}.`
              : ""}
        </p>
      ) : null}
      {quoteError ? (
        <div className="pos-cart-item__agreement-error" role="alert">
          {quoteError}
        </div>
      ) : null}

      <div className="pos-v2__cart-items">
        {cart.length ? (
          cart.map((item) => {
            const isItemRetained = item.saleCondition === "RETAINED";
            const isItemSimple = item.saleCondition === "SIMPLE";

            return (
              <div
                className={`pos-cart-item ${
                  isItemRetained
                    ? "pos-cart-item--retained"
                    : isItemSimple
                      ? "pos-cart-item--simple"
                      : "pos-cart-item--free"
                }`}
                key={item.product.id}
              >
                <div className="pos-cart-item__main">
                  <div
                    className={`pos-cart-item__icon ${
                      isItemRetained
                        ? "pos-cart-item__icon--retained"
                        : isItemSimple
                          ? "pos-cart-item__icon--simple"
                          : "pos-cart-item__icon--free"
                    }`}
                  >
                    {isItemRetained ? (
                      <AlertOctagon size={17} />
                    ) : isItemSimple ? (
                      <FileText size={17} />
                    ) : (
                      <Pill size={17} />
                    )}
                  </div>
                  <div className="pos-cart-item__info">
                    <strong>{item.product.name}</strong>
                    <span>{translateChoiceLabel(item.product.productType)}</span>
                    <span>{clp.format(Number(item.product.salePrice))} c/u</span>
                  </div>
                  <button
                    className="pos-cart-item__remove"
                    onClick={() => onRemoveItem(item.product.id)}
                    aria-label={`Quitar ${item.product.name}`}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>

                <div className="pos-cart-item__condition">
                  {isItemRetained ? (
                    <button
                      type="button"
                      className="pos-condition-tag pos-condition-tag--retained"
                      onClick={() => onEditCondition(item)}
                      title="Click para revisar o editar datos de receta retenida"
                    >
                      <ShieldCheck size={13} />
                      <strong>RECETA RETENIDA</strong>
                      {item.validator ? " · Autorizada" : ""}
                    </button>
                  ) : isItemSimple ? (
                    <button
                      type="button"
                      className="pos-condition-tag pos-condition-tag--simple"
                      onClick={() => onEditCondition(item)}
                      title="Click para cambiar condición"
                    >
                      <FileText size={13} />
                      <span>Con Receta Simple</span>
                    </button>
                  ) : (
                    <span className="pos-condition-tag pos-condition-tag--free">
                      Venta Libre (Sin receta)
                    </span>
                  )}
                </div>

                <label className="pos-cart-item__discount">
                  <span>
                    Descuento manual de esta línea (CLP)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={Number(item.product.salePrice) * item.quantity}
                    step={1}
                    value={item.discountAmount}
                    aria-label={`Descuento de ${item.product.name} en pesos`}
                    onChange={(event) =>
                      onUpdateDiscount(
                        item.product.id,
                        Number(event.target.value),
                      )
                    }
                  />
                </label>

                <div className="pos-cart-item__bottom">
                  <div className="pos-quantity">
                    <button
                      onClick={() =>
                        onUpdateQuantity(item.product.id, item.quantity - 1)
                      }
                      aria-label="Quitar una unidad"
                    >
                      <Minus size={14} />
                    </button>
                    <strong>{item.quantity}</strong>
                    <button
                      onClick={() =>
                        onUpdateQuantity(item.product.id, item.quantity + 1)
                      }
                      aria-label="Agregar una unidad"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                  <strong>
                    {clp.format(
                      Number(item.product.salePrice) * item.quantity -
                        item.discountAmount,
                    )}
                  </strong>
                </div>
              </div>
            );
          })
        ) : (
          <div className="pos-v2__cart-empty">
            <div>
              <ShoppingCart size={26} />
            </div>
            <strong>Tu venta está vacía</strong>
            <span>Selecciona productos para comenzar.</span>
          </div>
        )}
      </div>

      <div className="pos-v2__cart-footer">
        <div className="pos-v2__totals">
          <div>
            <span>Productos en venta</span>
            <strong>{units} unidad(es)</strong>
          </div>
          {agreementDiscount > 0 ? (
            <div>
              <span>Descuento del convenio</span>
              <strong>-{clp.format(agreementDiscount)}</strong>
            </div>
          ) : null}
          <div className="pos-v2__total">
            <span>Total a cobrar</span>
            <strong>{clp.format(total)}</strong>
          </div>
        </div>
        <button
          className={`pos-v2__checkout ${
            hasRetained
              ? "pos-v2__checkout--retained"
              : hasSimple
                ? "pos-v2__checkout--simple"
                : "pos-v2__checkout--free"
          }`}
          disabled={!cart.length || !hasOpenCash || !quoteReady}
          onClick={onOpenCheckout}
        >
          <ReceiptText size={18} />
          <span>
            {!hasOpenCash
              ? "Abrir caja para cobrar"
              : selectedAgreementId && !quoteReady
                ? quoteLoading
                  ? "Calculando convenio..."
                  : "Revisa los datos del convenio"
              : hasRetained
                ? "Cobrar venta con receta retenida"
                : hasSimple
                  ? "Cobrar venta con receta"
                  : "Continuar al pago"}
          </span>
          <ChevronRight size={17} />
        </button>
      </div>
    </aside>
  );
};
