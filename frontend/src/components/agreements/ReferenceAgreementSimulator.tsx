import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  calculateReferenceAgreement,
  referenceAgreementCategories,
  type ReferenceSimulationLine,
} from "../../lib/referenceAgreement";
import "./referenceAgreementSimulator.css";

const sourceUrl = "https://www.colmena.cl/dcto-promo/descuentos-salcobrand/";
const clp = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});

const createLine = (id: number): ReferenceSimulationLine => ({
  id: String(id),
  category: null,
  unitPrice: 0,
  quantity: 1,
});

export const ReferenceAgreementSimulator = () => {
  const [lines, setLines] = useState([createLine(1)]);
  const [nextId, setNextId] = useState(2);
  const [documentType, setDocumentType] = useState<"RECEIPT" | "INVOICE">(
    "RECEIPT",
  );
  const [hasOtherDiscount, setHasOtherDiscount] = useState(false);

  const result = calculateReferenceAgreement(
    lines,
    documentType,
    hasOtherDiscount,
  );

  const updateLine = (
    id: string,
    changes: Partial<ReferenceSimulationLine>,
  ) => {
    setLines((current) =>
      current.map((line) =>
        line.id === id ? { ...line, ...changes } : line,
      ),
    );
  };

  const addLine = () => {
    setLines((current) => [...current, createLine(nextId)]);
    setNextId((current) => current + 1);
  };

  const removeLine = (id: string) => {
    setLines((current) =>
      current.length > 1 ? current.filter((line) => line.id !== id) : current,
    );
  };

  return (
    <section className="module-panel reference-simulator">
      <header className="module-panel__header">
        <div>
          <span className="module-panel__eyebrow">Simulación educativa</span>
          <h2>Referencia Colmena–Salcobrand</h2>
          <p>Calcula un ejemplo; no crea un convenio ni modifica ventas.</p>
        </div>
      </header>

      <div className="reference-simulator__body">
        <div className="reference-simulator__notice" role="note">
          <strong>Solo referencia: beneficio publicado para farmacias Salcobrand.</strong>
          <p>
            Esta farmacia no debe presentarlo como afiliación propia ni usarlo
            en cobros reales. La clasificación de cada producto debe verificarse
            contra las bases vigentes.
          </p>
          <a href={sourceUrl} target="_blank" rel="noreferrer">
            Consultar fuente oficial de Colmena
          </a>
        </div>

        <div className="reference-simulator__controls">
          <label className="reference-simulator__field">
            <span>Documento de ejemplo</span>
            <select
              value={documentType}
              onChange={(event) =>
                setDocumentType(event.target.value === "INVOICE" ? "INVOICE" : "RECEIPT")
              }
            >
              <option value="RECEIPT">Boleta</option>
              <option value="INVOICE">Factura (excluida)</option>
            </select>
          </label>
          <label className="reference-simulator__check">
            <input
              type="checkbox"
              checked={hasOtherDiscount}
              onChange={(event) => setHasOtherDiscount(event.target.checked)}
            />
            <span>Ya existe otro convenio, oferta o descuento</span>
          </label>
        </div>

        <div className="reference-simulator__lines">
          <div className="reference-simulator__line reference-simulator__line--header">
            <span>Clasificación del producto</span>
            <span>Precio unitario</span>
            <span>Unidades</span>
            <span aria-hidden="true" />
          </div>
          {lines.map((line, index) => {
            const lineResult = result.lines[index];
            return (
              <div className="reference-simulator__line" key={line.id}>
                <label className="reference-simulator__field">
                  <span className="reference-simulator__mobile-label">
                    Clasificación del producto
                  </span>
                  <select
                    value={line.category ?? ""}
                    onChange={(event) => {
                      const category = referenceAgreementCategories.find(
                        (item) => item.value === event.target.value,
                      );
                      updateLine(line.id, {
                        category: category ? category.value : null,
                      });
                    }}
                  >
                    <option value="">Selecciona una clasificación</option>
                    {referenceAgreementCategories.map((category) => (
                      <option key={category.value} value={category.value}>
                        {category.label}
                        {category.discountPercent !== null
                          ? ` · ${category.discountPercent}%`
                          : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="reference-simulator__field">
                  <span className="reference-simulator__mobile-label">
                    Precio unitario
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={line.unitPrice}
                    onChange={(event) => {
                      const value = event.currentTarget.valueAsNumber;
                      updateLine(line.id, {
                        unitPrice: Number.isFinite(value) ? Math.max(0, value) : 0,
                      });
                    }}
                  />
                </label>
                <label className="reference-simulator__field">
                  <span className="reference-simulator__mobile-label">Unidades</span>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={line.quantity}
                    onChange={(event) => {
                      const value = event.currentTarget.valueAsNumber;
                      updateLine(line.id, {
                        quantity: Number.isFinite(value)
                          ? Math.max(1, Math.floor(value))
                          : 1,
                      });
                    }}
                  />
                </label>
                <button
                  className="button button--secondary button--sm reference-simulator__remove"
                  type="button"
                  onClick={() => removeLine(line.id)}
                  disabled={lines.length === 1}
                  aria-label={`Quitar producto ${index + 1}`}
                >
                  <Trash2 size={15} />
                  Quitar
                </button>
                <div className="reference-simulator__line-result" aria-live="polite">
                  <span>
                    {lineResult.discountedQuantity} un. con descuento
                    {lineResult.discountPercent !== null
                      ? ` · ${lineResult.discountPercent}%`
                      : ""}
                    {" · "}
                    {clp.format(lineResult.discountAmount)}
                  </span>
                  {lineResult.note ? <small>{lineResult.note}</small> : null}
                </div>
              </div>
            );
          })}
        </div>

        <button
          className="button button--secondary button--sm"
          type="button"
          onClick={addLine}
        >
          <Plus size={15} />
          Agregar producto al ejemplo
        </button>

        <div className="reference-simulator__summary" aria-live="polite">
          <div>
            <span>Subtotal de ejemplo</span>
            <strong>{clp.format(result.subtotal)}</strong>
          </div>
          <div>
            <span>Unidades con beneficio</span>
            <strong>{result.discountedUnits} / 4</strong>
          </div>
          <div>
            <span>Descuento referencial</span>
            <strong>{clp.format(result.discountAmount)}</strong>
          </div>
          <div>
            <span>Total simulado</span>
            <strong>{clp.format(result.totalAfterDiscount)}</strong>
          </div>
        </div>

        <p className="reference-simulator__terms">
          Según la publicación consultada: máximo 4 unidades por boleta, no
          acumulable con otros convenios/ofertas/descuentos y excluye ventas con
          factura. No se incluyen promociones mensuales ni productos adheridos.
        </p>
      </div>
    </section>
  );
};
