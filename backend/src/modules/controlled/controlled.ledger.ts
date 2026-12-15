export type LedgerRecordInput = {
  id: string;
  productId: string;
  movementType: string;
  status: string;
  quantity: number;
};

export type LedgerEntry = {
  folioNumber: number;
  folioCode: string;
  previousBalance: number;
  entryQuantity: number;
  exitQuantity: number;
  resultingBalance: number;
};

const ENTRY_MOVEMENTS = new Set([
  "PURCHASE_RECEIPT",
  "RETURN",
  "ADJUSTMENT_IN",
]);

export const isControlledEntryMovement = (movementType: string): boolean =>
  ENTRY_MOVEMENTS.has(movementType);

export const formatFolioCode = (folioNumber: number): string =>
  `ISP-${String(folioNumber).padStart(6, "0")}`;

/**
 * Calcula folio correlativo y saldos (anterior, entrada, salida, resultante)
 * por producto sobre los movimientos ordenados cronológicamente.
 */
export const computeControlledLedger = (
  chronologicalRecords: LedgerRecordInput[],
): Map<string, LedgerEntry> => {
  const balancesByProduct = new Map<string, number>();
  const ledger = new Map<string, LedgerEntry>();

  chronologicalRecords.forEach((record, index) => {
    const folioNumber = index + 1;
    const previousBalance = balancesByProduct.get(record.productId) ?? 0;

    let entryQuantity = 0;
    let exitQuantity = 0;

    if (record.status !== "CANCELLED") {
      if (isControlledEntryMovement(record.movementType)) {
        entryQuantity = record.quantity;
      } else {
        exitQuantity = record.quantity;
      }
    }

    const resultingBalance = previousBalance + entryQuantity - exitQuantity;
    balancesByProduct.set(record.productId, resultingBalance);

    ledger.set(record.id, {
      folioNumber,
      folioCode: formatFolioCode(folioNumber),
      previousBalance,
      entryQuantity,
      exitQuantity,
      resultingBalance,
    });
  });

  return ledger;
};
