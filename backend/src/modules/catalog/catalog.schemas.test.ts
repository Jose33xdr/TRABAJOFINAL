import { describe, expect, it } from "vitest";
import { productUpdateSchema } from "./catalog.schemas.js";

describe("productUpdateSchema", () => {
  it("does not apply create defaults to omitted update fields", () => {
    expect(productUpdateSchema.parse({ name: "Nombre actualizado" })).toEqual({
      name: "Nombre actualizado",
    });
  });
});
