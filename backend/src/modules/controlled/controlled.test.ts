import { describe, expect, it } from "vitest";
import { computeControlledLedger } from "./controlled.ledger.js";

describe("Controlled Ledger (Libro ISP)", () => {
  it("asigna folio correlativo y calcula saldos por producto", () => {
    const ledger = computeControlledLedger([
      {
        id: "r1",
        productId: "prod-a",
        movementType: "PURCHASE_RECEIPT",
        status: "ACTIVE",
        quantity: 20,
      },
      {
        id: "r2",
        productId: "prod-b",
        movementType: "PURCHASE_RECEIPT",
        status: "ACTIVE",
        quantity: 10,
      },
      {
        id: "r3",
        productId: "prod-a",
        movementType: "DISPENSATION",
        status: "ACTIVE",
        quantity: 3,
      },
      {
        id: "r4",
        productId: "prod-a",
        movementType: "RETURN",
        status: "ACTIVE",
        quantity: 1,
      },
      {
        id: "r5",
        productId: "prod-a",
        movementType: "DESTRUCTION",
        status: "CANCELLED",
        quantity: 5,
      },
    ]);

    expect(ledger.get("r1")).toEqual({
      folioNumber: 1,
      folioCode: "ISP-000001",
      previousBalance: 0,
      entryQuantity: 20,
      exitQuantity: 0,
      resultingBalance: 20,
    });

    expect(ledger.get("r2")).toEqual({
      folioNumber: 2,
      folioCode: "ISP-000002",
      previousBalance: 0,
      entryQuantity: 10,
      exitQuantity: 0,
      resultingBalance: 10,
    });

    expect(ledger.get("r3")).toEqual({
      folioNumber: 3,
      folioCode: "ISP-000003",
      previousBalance: 20,
      entryQuantity: 0,
      exitQuantity: 3,
      resultingBalance: 17,
    });

    expect(ledger.get("r4")).toEqual({
      folioNumber: 4,
      folioCode: "ISP-000004",
      previousBalance: 17,
      entryQuantity: 1,
      exitQuantity: 0,
      resultingBalance: 18,
    });

    expect(ledger.get("r5")).toEqual({
      folioNumber: 5,
      folioCode: "ISP-000005",
      previousBalance: 18,
      entryQuantity: 0,
      exitQuantity: 0,
      resultingBalance: 18,
    });
  });
});
