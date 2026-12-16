import { AlertOctagon, CheckCircle2, FileText } from "lucide-react";
import { useState } from "react";
import { ActionModal, type ActionField } from "../ui/ActionModal";
import type { FormValue, FormValuesMap } from "../../lib/formValidation";
import "./pos.module.css";

export type CheckoutValues = Record<string, string | number | boolean> & {
  prescriptionFile?: File;
};

const isInvoice = (values: FormValuesMap) =>
  values.taxDocumentType === "INVOICE";
const isElectronicPrescription = (values: FormValuesMap) =>
  values.prescriptionFormat === "DIGITAL";

const validatePrescriptionIssueDate = (value: FormValue) => {
  const date = String(value ?? "");
  const [year, month, day] = date.split("-").map(Number);
  const issueDay = Date.UTC(year, month - 1, day);
  if (
    !date ||
    !Number.isFinite(issueDay) ||
    new Date(issueDay).toISOString().slice(0, 10) !== date
  ) {
    return "Ingresa una fecha de emisión válida.";
  }

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) =>
    Number(parts.find((entry) => entry.type === type)?.value);
  const today = Date.UTC(part("year"), part("month") - 1, part("day"));
  if (issueDay > today) {
    return "La fecha de emisión de la receta no puede ser futura.";
  }
  if ((today - issueDay) / 86_400_000 > 30) {
    return "Alerta: receta vencida. La receta supera los 30 días corridos de vigencia.";
  }
  return null;
};

const checkoutFieldsBase: ActionField[] = [
  {
    name: "paymentMethod",
    label: "Medio de pago",
    type: "select",
    required: true,
    hint: "Selecciona cómo paga el cliente (Efectivo, Débito, Crédito o Transferencia).",
    options: [
      { value: "CASH", label: "Efectivo" },
      { value: "DEBIT_CARD", label: "Débito" },
      { value: "CREDIT_CARD", label: "Crédito" },
      { value: "BANK_TRANSFER", label: "Transferencia" },
      { value: "OTHER", label: "Otro" },
    ],
  },
  {
    name: "taxDocumentType",
    label: "Documento",
    type: "select",
    required: true,
    hint: "Elige el comprobante tributario a emitir (Boleta o Factura).",
    options: [
      { value: "RECEIPT", label: "Boleta" },
      { value: "INVOICE", label: "Factura" },
    ],
  },
  {
    name: "referenceCode",
    label: "Referencia pago",
    showIf: (values) => values.paymentMethod !== "CASH",
    hint: "N° de operación o código de autorización del voucher (solo para pagos con tarjeta o transferencia).",
  },

  // Datos exclusivos de factura. La venta de mostrador no pide datos
  // personales: solo se solicitan estos campos cuando se emite factura.
  {
    name: "customerRut",
    label: "RUT del cliente",
    requiredIf: isInvoice,
    showIf: isInvoice,
    hint: "Se valida el formato del RUT, no la afiliación con la institución.",
  },
  {
    name: "customerBusinessName",
    label: "Razón social",
    requiredIf: isInvoice,
    showIf: isInvoice,
  },
  {
    name: "customerBusinessActivity",
    label: "Giro",
    requiredIf: isInvoice,
    showIf: isInvoice,
  },
  {
    name: "customerAddress",
    label: "Dirección",
    requiredIf: isInvoice,
    showIf: isInvoice,
  },
  {
    name: "notes",
    label: "Notas",
    type: "textarea",
    hint: "Observaciones adicionales del despacho (ej. retira un tercero autorizado, dosis parcial, etc.).",
  },
];

type Props = {
  open: boolean;
  total: number;
  initialValues: Record<string, unknown>;
  busy: boolean;
  error: string;
  hasRetained?: boolean;
  hasSimple?: boolean;
  requiresCustomerRut?: boolean;
  onClose: () => void;
  onSubmit: (values: CheckoutValues, prescriptionFile?: File) => void | Promise<void>;
};

export const PosCheckoutModal = ({
  open,
  total,
  initialValues,
  busy,
  error,
  hasRetained = false,
  hasSimple = false,
  requiresCustomerRut = false,
  onClose,
  onSubmit,
}: Props) => {
  const [prescriptionFile, setPrescriptionFile] = useState<File | undefined>();

  const prescriptionFields: ActionField[] = hasRetained
    ? [
        {
          name: "prescriptionFormat",
          label: "Formato de receta",
          type: "select",
          required: true,
          hint: "Indica si la receta es en papel (se debe timbrar y archivar) o digital con folio/QR.",
          options: [
            { value: "PHYSICAL", label: "Física retenida" },
            { value: "DIGITAL", label: "Digital / Electrónica" },
          ],
        },
        {
          name: "prescriptionCode",
          label: "Folio / N° de receta",
          requiredIf: isElectronicPrescription,
          validate: (value, values) =>
            isElectronicPrescription(values) &&
            /^S\/N$/i.test(String(value).trim())
              ? "Ingresa el folio real de la receta electrónica; S/N solo se admite para recetas físicas."
              : null,
          hint: "Ingresa el código o folio de la receta electrónica. Si es física y no tiene folio, déjalo en blanco o ingresa S/N.",
        },
        {
          name: "prescriptionIssuedAt",
          label: "Fecha de emisión de la receta",
          type: "date",
          required: true,
          validate: validatePrescriptionIssueDate,
          hint: "Fecha escrita por el médico. La receta retenida tiene una vigencia máxima de 30 días corridos.",
        },
        {
          name: "prescriptionPatientRut",
          label: "RUT de quien retira / paciente",
          required: true,
          hint: "RUT de la persona que retira el medicamento en mesón. Escríbelo sin puntos; el guion se agrega solo.",
        },
        {
          name: "prescriptionPatientName",
          label: "Nombre de quien retira / paciente",
          required: true,
          hint: "Nombre y apellido de quien retira el medicamento (debe coincidir con su cédula de identidad).",
        },
        {
          name: "prescriptionPrescriberName",
          label: "Nombre del médico / prescriptor",
          required: true,
          hint: "Nombre completo del profesional que firma la receta (revisar timbre o encabezado).",
        },
        {
          name: "prescriptionPrescriberRut",
          label: "RUT del prescriptor (opcional)",
          hint: "RUT del médico si aparece en el timbre o receta. Escríbelo sin puntos.",
        },
      ]
    : [];

  const fields: ActionField[] = [
    ...checkoutFieldsBase.slice(0, 2),
    ...prescriptionFields,
    ...checkoutFieldsBase.slice(2).map((field) =>
      field.name === "customerRut"
        ? {
            ...field,
            requiredIf: (values: FormValuesMap) =>
              isInvoice(values) || requiresCustomerRut,
            showIf: (values: FormValuesMap) =>
              isInvoice(values) || requiresCustomerRut,
          }
        : field,
    ),
  ];
  const description = `Total a pagar: ${new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  }).format(total)} · ${
    hasRetained
      ? "Completa los datos de la receta retenida."
      : "Venta de mostrador sin datos personales (salvo factura)."
  }`;
  const banner = hasRetained ? (
    <div className="pos-checkout-alert pos-checkout-alert--retained" role="alert">
      <AlertOctagon size={24} className="pos-checkout-alert__icon" />
      <div>
        <strong>⛔ ATENCIÓN: VENTA CON RECETA RETENIDA OBLIGATORIA</strong>
        <p>
          Esta venta incluye medicamentos sujetos a control legal estricto.
          Es <strong>obligatorio haber solicitado y retenido físicamente la receta médica original</strong> en la farmacia antes de procesar el cobro y entregar los productos.
        </p>
        <label>
          Adjuntar respaldo digital (opcional: PDF, JPEG, PNG o WebP; máximo 10 MB)
          <input
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={(event) =>
              setPrescriptionFile(event.currentTarget.files?.[0])
            }
          />
        </label>
      </div>
    </div>
  ) : hasSimple ? (
    <div className="pos-checkout-alert pos-checkout-alert--simple" role="status">
      <FileText size={22} className="pos-checkout-alert__icon" />
      <div>
        <strong>📋 VENTA CON RECETA MÉDICA SIMPLE</strong>
        <p>
          Verifique que el cliente haya exhibido la receta médica simple correspondiente antes de concretar la venta y entregar los medicamentos.
        </p>
      </div>
    </div>
  ) : (
    <div className="pos-checkout-alert pos-checkout-alert--free" role="status">
      <CheckCircle2 size={20} className="pos-checkout-alert__icon" />
      <div>
        <strong>✅ VENTA LIBRE (SIN RECETA)</strong>
        <p>Productos de mostrador de dispensación directa sin exigencia de receta médica.</p>
      </div>
    </div>
  );

  return (
    <ActionModal
      open={open}
      title={
        hasRetained
          ? "Finalizar venta (RECETA RETENIDA)"
          : hasSimple
            ? "Finalizar venta (Con Receta)"
            : "Finalizar venta (Sin Receta)"
      }
      description={description}
      banner={banner}
      fields={fields}
      initialValues={initialValues}
      busy={busy}
      error={error}
      onClose={onClose}
      onSubmit={(values) => onSubmit(values, prescriptionFile)}
    />
  );
};
