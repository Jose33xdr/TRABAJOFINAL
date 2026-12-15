export const REFERENCE_MAX_DISCOUNTED_UNITS = 4;

export const referenceAgreementCategories = [
  { value: "GENERIC_MEDICINE", label: "Medicamento genérico", discountPercent: 20 },
  { value: "BIOEQUIVALENT", label: "Medicamento bioequivalente", discountPercent: 18 },
  { value: "MEDICINE", label: "Otro medicamento", discountPercent: 12 },
  { value: "MEDICAL_SUPPLY", label: "Insumo médico", discountPercent: 12 },
  { value: "NATURAL_PRODUCT", label: "Producto natural", discountPercent: 20 },
  { value: "MAGISTRAL", label: "Recetario magistral", discountPercent: 20 },
  { value: "CLUNY", label: "Producto Cluny", discountPercent: 25 },
  { value: "DYE_MAKEUP", label: "Tintura o maquillaje", discountPercent: 10 },
  { value: "HAIR_CARE", label: "Cuidado capilar", discountPercent: 5 },
  { value: "VACCINE", label: "Vacuna (excluida)", discountPercent: null },
  { value: "ONCOLOGY", label: "Medicamento oncológico (excluido)", discountPercent: null },
  { value: "IMMUNOLOGIC", label: "Medicamento inmunológico (excluido)", discountPercent: null },
  { value: "VETERINARY", label: "Medicina veterinaria (excluida)", discountPercent: null },
  { value: "GENERAL_FOOD", label: "Alimento general (excluido)", discountPercent: null },
  { value: "CENABAST", label: "Producto farmacéutico Cenabast (excluido)", discountPercent: null },
] as const;

export type ReferenceAgreementCategory =
  (typeof referenceAgreementCategories)[number]["value"];

export type ReferenceSimulationLine = {
  id: string;
  category: ReferenceAgreementCategory | null;
  unitPrice: number;
  quantity: number;
};

export type ReferenceSimulationResult = {
  subtotal: number;
  discountAmount: number;
  totalAfterDiscount: number;
  discountedUnits: number;
  lines: Array<{
    id: string;
    discountPercent: number | null;
    discountedQuantity: number;
    discountAmount: number;
    note: string | null;
  }>;
};

type ReferenceDocumentType = "RECEIPT" | "INVOICE";

export const calculateReferenceAgreement = (
  lines: ReferenceSimulationLine[],
  documentType: ReferenceDocumentType,
  hasOtherDiscount: boolean,
): ReferenceSimulationResult => {
  lines.forEach((line) => {
    if (!Number.isFinite(line.unitPrice) || line.unitPrice < 0) {
      throw new RangeError("El precio debe ser un número no negativo");
    }
    if (!Number.isInteger(line.quantity) || line.quantity < 1) {
      throw new RangeError("La cantidad debe ser un entero mayor que cero");
    }
  });

  const subtotal = lines.reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0,
  );
  let remainingUnits = REFERENCE_MAX_DISCOUNTED_UNITS;
  const blockedNote =
    documentType === "INVOICE"
      ? "Las ventas con factura están excluidas."
      : hasOtherDiscount
        ? "No se combina con otros convenios, ofertas o descuentos."
        : null;

  const results = lines.map((line) => {
    const category = referenceAgreementCategories.find(
      (item) => item.value === line.category,
    );
    const rate = category?.discountPercent ?? null;

    if (blockedNote) {
      return {
        id: line.id,
        discountPercent: rate,
        discountedQuantity: 0,
        discountAmount: 0,
        note: blockedNote,
      };
    }

    if (!category) {
      return {
        id: line.id,
        discountPercent: null,
        discountedQuantity: 0,
        discountAmount: 0,
        note: "Selecciona la clasificación del producto.",
      };
    }

    if (category.discountPercent === null) {
      return {
        id: line.id,
        discountPercent: null,
        discountedQuantity: 0,
        discountAmount: 0,
        note: "Esta categoría está excluida del beneficio de referencia.",
      };
    }

    const discountedQuantity = Math.min(line.quantity, remainingUnits);
    remainingUnits -= discountedQuantity;
    const discountAmount = Math.round(
      (line.unitPrice * discountedQuantity * category.discountPercent) / 100,
    );
    const note =
      discountedQuantity < line.quantity
        ? `El límite de ${REFERENCE_MAX_DISCOUNTED_UNITS} unidades por boleta fue alcanzado.`
        : null;

    return {
      id: line.id,
      discountPercent: category.discountPercent,
      discountedQuantity,
      discountAmount,
      note,
    };
  });

  const discountAmount = results.reduce(
    (sum, line) => sum + line.discountAmount,
    0,
  );

  return {
    subtotal,
    discountAmount,
    totalAfterDiscount: Math.max(0, subtotal - discountAmount),
    discountedUnits: results.reduce(
      (sum, line) => sum + line.discountedQuantity,
      0,
    ),
    lines: results,
  };
};
