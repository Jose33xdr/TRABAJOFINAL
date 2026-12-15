import { AlertOctagon, CheckCircle2, FileText } from "lucide-react";
import { ActionModal, type ActionField } from "../ui/ActionModal";
import "./pos.module.css";

export type CheckoutValues = Record<string, string | number | boolean>;

export type PosAgreementOption = {
  id: string;
  code: string;
  name: string;
  discountPercent: number | string;
  maxCoverageAmount: number | string | null;
};

const clp = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});

const isInvoice = (values: Record<string, unknown>) =>
  values.taxDocumentType === "INVOICE";

const checkoutFieldsBase: ActionField[] = [
  {
    name: "paymentMethod",
    label: "Medio de pago",
    type: "select",
    required: true,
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
    options: [
      { value: "RECEIPT", label: "Boleta" },
      { value: "INVOICE", label: "Factura" },
    ],
  },
  { name: "referenceCode", label: "Referencia pago" },

  // Datos exclusivos de factura. La venta de mostrador no pide datos
  // personales: solo se solicitan estos campos cuando se emite factura.
  {
    name: "customerRut",
    label: "RUT del cliente (factura)",
    requiredIf: isInvoice,
    showIf: isInvoice,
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
  { name: "notes", label: "Notas", type: "textarea" },
];

type Props = {
  open: boolean;
  total: number;
  initialValues: Record<string, unknown>;
  busy: boolean;
  error: string;
  hasRetained?: boolean;
  hasSimple?: boolean;
  agreements?: PosAgreementOption[];
  onClose: () => void;
  onSubmit: (values: CheckoutValues) => void | Promise<void>;
};

export const PosCheckoutModal = ({
  open,
  total,
  initialValues,
  busy,
  error,
  hasRetained = false,
  hasSimple = false,
  agreements = [],
  onClose,
  onSubmit,
}: Props) => {
  const prescriptionFields: ActionField[] = hasRetained
    ? [
        {
          name: "prescriptionCode",
          label: "Folio / N° de receta retenida",
          required: true,
        },
        {
          name: "prescriptionFormat",
          label: "Formato de receta",
          type: "select",
          required: true,
          options: [
            { value: "PHYSICAL", label: "Física retenida" },
            { value: "DIGITAL", label: "Digital / Electrónica" },
          ],
        },
        {
          name: "prescriptionPatientRut",
          label: "RUT de quien retira / paciente",
          required: true,
        },
        {
          name: "prescriptionPatientName",
          label: "Nombre de quien retira / paciente",
          required: true,
        },
        {
          name: "prescriptionPrescriberName",
          label: "Nombre del médico / prescriptor",
          required: true,
        },
        {
          name: "prescriptionPrescriberRut",
          label: "RUT del prescriptor (opcional)",
        },
        {
          name: "prescriptionPrescriberLicense",
          label: "Registro / Colegio Médico (opcional)",
        },
      ]
    : [];

  const fields: ActionField[] = [
    ...checkoutFieldsBase.slice(0, 2),
    ...prescriptionFields,
    ...(agreements.length > 0
      ? [
          {
            name: "agreementId",
            label: "Convenio Isapre / Seguro (opcional)",
            type: "select" as const,
            options: [
              { value: "", label: "Sin convenio" },
              ...agreements.map((a) => ({
                value: a.id,
                label: `${a.name} (${Number(a.discountPercent)}% dcto${
                  a.maxCoverageAmount !== null
                    ? `, tope ${clp.format(Number(a.maxCoverageAmount))}`
                    : ""
                })`,
              })),
            ],
          },
        ]
      : []),
    ...checkoutFieldsBase.slice(2),
  ];
  const description = (values: Record<string, unknown>) => {
    const agreement = agreements.find((item) => item.id === values.agreementId);
    if (!agreement) {
      return `Total a pagar: ${clp.format(total)} · Venta de mostrador sin datos personales (salvo factura).`;
    }

    const percent = Number(agreement.discountPercent);
    const rawDiscount = Math.round((total * percent) / 100);
    const cap =
      agreement.maxCoverageAmount === null
        ? total
        : Math.round(Number(agreement.maxCoverageAmount));
    const appliedDiscount = Math.max(0, Math.min(rawDiscount, cap, total));

    return `Subtotal: ${clp.format(total)} · Descuento del convenio: -${clp.format(appliedDiscount)} · Total a pagar: ${clp.format(total - appliedDiscount)}.`;
  };
  const banner = hasRetained ? (
    <div className="pos-checkout-alert pos-checkout-alert--retained" role="alert">
      <AlertOctagon size={24} className="pos-checkout-alert__icon" />
      <div>
        <strong>⛔ ATENCIÓN: VENTA CON RECETA RETENIDA OBLIGATORIA</strong>
        <p>
          Esta venta incluye medicamentos sujetos a control legal estricto.
          Es <strong>obligatorio haber solicitado y retenido físicamente la receta médica original</strong> en la farmacia antes de procesar el cobro y entregar los productos.
        </p>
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
      onSubmit={onSubmit}
    />
  );
};
