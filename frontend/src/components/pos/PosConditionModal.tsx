import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  FileText,
  X,
} from "lucide-react";
import { useState } from "react";
import {
  SALE_CONDITIONS,
  saleConditionLabel,
  type SaleCondition,
} from "../../lib/saleConditions";
import type { PosValidator } from "./PosCartTable";
import "../ui/ui.module.css";
import "./pos.module.css";

export type ConditionConfirmValues = {
  saleCondition: SaleCondition;
  validator: PosValidator | null;
};

type Props = {
  open: boolean;
  productName: string;
  registeredCondition: SaleCondition;
  initialCondition?: SaleCondition;
  initialValidator?: PosValidator | null;
  canAuthorizeRetained: boolean;
  currentUserName: string;
  onClose: () => void;
  onConfirm: (values: ConditionConfirmValues) => void;
};

export const PosConditionModal = ({
  open,
  productName,
  registeredCondition,
  initialCondition,
  initialValidator,
  canAuthorizeRetained,
  currentUserName,
  onClose,
  onConfirm,
}: Props) => {
  const [condition, setCondition] = useState<SaleCondition>(
    initialCondition ?? registeredCondition,
  );
  const [password, setPassword] = useState(initialValidator?.password ?? "");
  const [prescriptionConfirmed, setPrescriptionConfirmed] = useState(false);
  const [error, setError] = useState("");

  if (!open) return null;

  const isRetained = condition === "RETAINED";
  const isSimple = condition === "SIMPLE";
  const isNone = condition === "NONE";

  const handleConditionChange = (nextCondition: SaleCondition) => {
    setCondition(nextCondition);
    setError("");

    if (registeredCondition === "RETAINED" && nextCondition !== "RETAINED") {
      setError(
        "⚠️ ATENCIÓN: Este medicamento está registrado bajo control legal estricto (Receta Retenida). SÍ O SÍ debe venderse como Con Receta Retenida.",
      );
    } else if (registeredCondition === "SIMPLE" && nextCondition === "NONE") {
      setError(
        "⚠️ Este medicamento exige receta médica simple por normativa. Debe seleccionar Con Receta Simple.",
      );
    }
  };

  const submit = () => {
    if (condition !== registeredCondition) {
      setError(
        `La condición seleccionada ("${saleConditionLabel(
          condition,
        )}") no coincide con la exigencia del medicamento ("${saleConditionLabel(
          registeredCondition,
        )}"). Debe seleccionar la opción requerida por el medicamento para continuar.`,
      );
      return;
    }

    if (isSimple && !prescriptionConfirmed) {
      setError("Debe confirmar que el cliente presentó la receta médica simple.");
      return;
    }

    if (isRetained && !prescriptionConfirmed) {
      setError(
        "Debe confirmar que el cliente presentó la receta médica correspondiente.",
      );
      return;
    }

    if (isRetained && !canAuthorizeRetained) {
      setError(
        "La sesión actual no pertenece a un Químico Farmacéutico o Administrador. Inicia sesión con una cuenta autorizada.",
      );
      return;
    }

    if (isRetained && !password) {
      setError("Ingresa la contraseña de sesión para autorizar esta venta.");
      return;
    }

    onConfirm({
      saleCondition: condition,
      validator: isRetained && password ? { password } : null,
    });
  };

  return (
    <div className="action-modal__backdrop" role="presentation">
      <section
        className={`action-modal pos-condition pos-condition--${condition.toLowerCase()}`}
        role="dialog"
        aria-modal="true"
        aria-label="Confirmar condición de venta"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header
          className={`action-modal__header pos-condition__header pos-condition__header--${condition.toLowerCase()}`}
        >
          <div>
            <div className="pos-condition__header-badge">
              {condition === "RETAINED" ? (
                <span>🔴 Control Legal · Receta Retenida</span>
              ) : condition === "SIMPLE" ? (
                <span>🟡 Dispensación · Receta Simple</span>
              ) : (
                <span>🟢 Venta Directa · Sin Receta</span>
              )}
            </div>
            <h2 style={{ fontSize: "1.15rem", fontWeight: 800 }}>
              Confirmar condición de receta antes de la venta
            </h2>
            <p style={{ marginTop: 4, fontWeight: 500 }}>
              Producto: <strong>{productName}</strong> · Exigencia registrada:{" "}
              <span
                className={`status-badge status-badge--${
                  registeredCondition === "RETAINED"
                    ? "cancelled"
                    : registeredCondition === "SIMPLE"
                      ? "pending"
                      : "active"
                }`}
              >
                {saleConditionLabel(registeredCondition)}
              </span>
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </header>

        <div className="action-modal__body">
          {/* BANNER DESTACADO SEGÚN EL TIPO DE RECETA */}
          {registeredCondition === "RETAINED" || isRetained ? (
            <div className="pos-condition__banner pos-condition__banner--retained" role="alert">
              <div className="pos-condition__banner-icon">
                <AlertOctagon size={28} />
              </div>
              <div className="pos-condition__banner-body">
                <strong>⛔ MEDICAMENTO SÍ O SÍ CON RECETA RETENIDA</strong>
                <p>
                  Este producto está regulado bajo control legal de estupefacientes o psicotrópicos.
                  <strong> Es estrictamente obligatorio solicitar la receta médica correspondiente al cliente y contar con la autorización del Químico Farmacéutico o Administrador</strong> antes de dispensar.
                </p>
                <div className="pos-condition__banner-steps">
                  <span>1. Solicite y verifique la receta médica correspondiente.</span>
                  <span>2. Confirme que la venta cuenta con la autorización requerida.</span>
                  <span>3. Requiere clave de Químico Farmacéutico o Administrador.</span>
                </div>
              </div>
            </div>
          ) : isSimple ? (
            <div className="pos-condition__banner pos-condition__banner--simple" role="status">
              <div className="pos-condition__banner-icon">
                <FileText size={26} />
              </div>
              <div className="pos-condition__banner-body">
                <strong>📋 VENTA BAJO RECETA MÉDICA SIMPLE</strong>
                <p>
                  El cliente <strong>debe exhibir la receta médica correspondiente</strong>.
                  Verifique que la prescripción esté vigente y con la posología indicada antes de entregar. La receta se devuelve al cliente.
                </p>
              </div>
            </div>
          ) : (
            <div className="pos-condition__banner pos-condition__banner--free" role="status">
              <div className="pos-condition__banner-icon">
                <CheckCircle2 size={24} />
              </div>
              <div className="pos-condition__banner-body">
                <strong>✅ VENTA LIBRE (SIN RECETA)</strong>
                <p>
                  Medicamento o artículo de venta directa en mostrador. No requiere prescripción médica.
                </p>
              </div>
            </div>
          )}

          <div className="action-field" style={{ marginTop: 14 }}>
            <div className="action-field__top">
              <label className="action-field__label" htmlFor="pos-condition">
                Tipo de venta a aplicar para este producto <span className="action-field__required">*</span>
              </label>
            </div>
            <select
              id="pos-condition"
              value={condition}
              onChange={(event) =>
                handleConditionChange(event.target.value as SaleCondition)
              }
              className={`pos-condition-select pos-condition-select--${condition.toLowerCase()}`}
            >
              {SALE_CONDITIONS.map((value) => (
                <option value={value} key={value}>
                  {value === "RETAINED"
                    ? "🔴 Con receta retenida (Exige autorización del Químico Farmacéutico o Administrador)"
                    : value === "SIMPLE"
                      ? "🟡 Con receta simple (Exige exhibición de receta médica)"
                      : "🟢 Sin receta (Venta libre directa)"}
                </option>
              ))}
            </select>
            <span className="action-field__hint">
              {registeredCondition === "RETAINED"
                ? "⚠️ Este medicamento SÍ O SÍ requiere Receta Retenida. No puede venderse sin ella."
                : `Exigencia registrada del producto: ${saleConditionLabel(registeredCondition)}.`}
            </span>
          </div>

          {isRetained ? (
            <div className="pos-retained-box">
              <div className="pos-validator-fields">
                {canAuthorizeRetained ? (
                  <div className="action-field">
                    <div className="action-field__top">
                      <label
                        className="action-field__label"
                        htmlFor="pos-validator-password"
                      >
                        Contraseña de sesión · {currentUserName}{" "}
                        <span className="action-field__required">*</span>
                      </label>
                    </div>
                    <input
                      id="pos-validator-password"
                      type="password"
                      value={password}
                      autoComplete="current-password"
                      onChange={(event) => {
                        setPassword(event.target.value);
                        setError("");
                      }}
                      placeholder="Contraseña de tu sesión"
                    />
                  </div>
                ) : (
                  <div className="alert alert--error" role="alert">
                    La sesión actual no pertenece a un Químico Farmacéutico o
                    Administrador. Inicia sesión con una cuenta autorizada.
                  </div>
                )}
              </div>
            </div>
          ) : null}

          {!isNone ? (
            <div
              className={`pos-condition__check-box ${
                isRetained ? "pos-condition__check-box--retained" : "pos-condition__check-box--simple"
              }`}
            >
              <label
                className="action-field__label"
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                  cursor: "pointer",
                  margin: 0,
                }}
              >
                <input
                  type="checkbox"
                  checked={prescriptionConfirmed}
                  onChange={(event) => {
                    setPrescriptionConfirmed(event.target.checked);
                    setError("");
                  }}
                  style={{ marginTop: 3, width: 18, height: 18, cursor: "pointer" }}
                />
                <span style={{ fontSize: "0.82rem", fontWeight: 600, lineHeight: 1.4 }}>
                  {isRetained ? (
                    <>
                      <strong>Confirmo que el cliente presentó la receta médica correspondiente</strong> y que la venta fue autorizada por el profesional competente.
                    </>
                  ) : (
                    <>
                      <strong>Confirmo que el cliente presentó la receta médica simple correspondiente</strong> y he verificado la indicación médica.
                    </>
                  )}
                  <span className="action-field__required" style={{ marginLeft: 4 }}>*</span>
                </span>
              </label>
            </div>
          ) : null}

          {error ? (
            <div className="alert alert--error" role="alert" style={{ marginTop: 12 }}>
              <AlertTriangle size={17} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          ) : null}
        </div>

        <footer className="action-modal__footer">
          <button type="button" className="button button--secondary" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className={`button ${
              isRetained
                ? "button--retained"
                : isSimple
                  ? "button--simple"
                  : "button--primary"
            }`}
            onClick={submit}
          >
            {isRetained
              ? "Confirmar autorización y agregar"
              : isSimple
                ? "Confirmar receta y agregar"
                : "Agregar producto"}
          </button>
        </footer>
      </section>
    </div>
  );
};
