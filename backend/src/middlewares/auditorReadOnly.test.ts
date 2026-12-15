import { describe, expect, it } from "vitest";

import { isAuditorMutationBlocked } from "./auditorReadOnly.js";

describe("isAuditorMutationBlocked", () => {
  it("bloquea crear, editar, vender y eliminar para AUDITOR", () => {
    expect(isAuditorMutationBlocked("AUDITOR", "POST", "/api/sales/checkout")).toBe(
      true,
    );
    expect(isAuditorMutationBlocked("AUDITOR", "PATCH", "/api/products/1")).toBe(
      true,
    );
    expect(isAuditorMutationBlocked("AUDITOR", "PUT", "/api/inventory/1")).toBe(
      true,
    );
    expect(isAuditorMutationBlocked("AUDITOR", "DELETE", "/api/sales/1")).toBe(
      true,
    );
  });

  it("permite consultar y exportar (solo lectura)", () => {
    expect(isAuditorMutationBlocked("AUDITOR", "GET", "/api/reports/audit")).toBe(
      false,
    );
    expect(
      isAuditorMutationBlocked("AUDITOR", "GET", "/api/reports/sales.xlsx"),
    ).toBe(false);
  });

  it("permite cerrar la propia sesión", () => {
    expect(isAuditorMutationBlocked("AUDITOR", "POST", "/api/auth/logout")).toBe(
      false,
    );
  });

  it("no afecta a otros roles", () => {
    expect(isAuditorMutationBlocked("VENDEDOR", "POST", "/api/sales/checkout")).toBe(
      false,
    );
    expect(isAuditorMutationBlocked("ADMIN", "DELETE", "/api/products/1")).toBe(
      false,
    );
  });
});
