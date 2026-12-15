import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";

const API_URL = (process.env.E2E_API_URL ?? "http://127.0.0.1:3100/api").replace(
  /\/+$/,
  "",
);
const ADMIN_USER = process.env.E2E_ADMIN_USER ?? "admin";
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? "";

type JsonObject = Record<string, unknown>;

const asArray = (value: unknown): JsonObject[] =>
  Array.isArray(value) ? (value as JsonObject[]) : [];

async function apiCall(
  request: APIRequestContext,
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {},
): Promise<JsonObject> {
  const response = await request.fetch(`${API_URL}${path}`, {
    method: options.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    data: options.body,
  });

  const payload = (await response.json().catch(() => null)) as
    | JsonObject
    | null;

  if (!response.ok()) {
    throw new Error(
      `${options.method ?? "GET"} ${path} respondió ${response.status()}: ${JSON.stringify(payload)}`,
    );
  }

  return payload ?? {};
}

const addDays = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString();
};

/**
 * Prepara un producto con stock real usando la API de la base DEMO.
 * El nombre empieza con "AAA" para que aparezca primero en el catálogo
 * (el POS ordena por nombre y carga hasta 100 productos).
 */
async function prepararProductoConStock(request: APIRequestContext) {
  const stamp = Date.now();
  const login = await apiCall(request, "/auth/login", {
    method: "POST",
    body: { username: ADMIN_USER, password: ADMIN_PASSWORD },
  });
  const token = login.accessToken as string;

  const productName = `AAA E2E NAV ${stamp}`;
  const createdProduct = await apiCall(request, "/products", {
    method: "POST",
    token,
    body: {
      name: productName,
      productType: "MEDICINE",
      prescriptionType: "NONE",
      salePrice: 1990,
      purchasePrice: 900,
      minimumStock: 0,
    },
  });
  const product = createdProduct.product as JsonObject;

  const suppliers = await apiCall(request, "/suppliers?limit=100", { token });
  const supplier = asArray(suppliers.items).find((item) => item.isActive);
  if (!supplier) throw new Error("No hay proveedor activo en la base DEMO");

  const locations = await apiCall(request, "/inventory/locations", { token });
  const warehouse = asArray(locations.locations).find(
    (item) => item.code === "BOD-PRINCIPAL",
  );
  if (!warehouse) throw new Error("No existe la ubicación BOD-PRINCIPAL");

  const createdOrder = await apiCall(request, "/purchases", {
    method: "POST",
    token,
    body: {
      code: `E2E-NAV-OC-${stamp}`,
      supplierId: supplier.id,
      taxRate: 19,
      details: [{ productId: product.id, quantityOrdered: 8, unitCost: 900 }],
    },
  });
  const order = createdOrder.order as JsonObject;

  await apiCall(request, `/purchases/${String(order.id)}/status`, {
    method: "PATCH",
    token,
    body: { status: "SENT" },
  });

  await apiCall(request, `/purchases/${String(order.id)}/receive`, {
    method: "POST",
    token,
    body: {
      code: `E2E-NAV-REC-${stamp}`,
      items: [
        {
          productId: product.id,
          batchNumber: `E2E-NAV-LOTE-${stamp}`,
          expirationDate: addDays(120),
          quantity: 8,
          purchasePrice: 900,
          locationId: warehouse.id,
        },
      ],
    },
  });

  const sessions = await apiCall(request, "/cash/sessions?limit=100", { token });
  const openSession = asArray(sessions.sessions).find(
    (item) => item.status === "OPEN",
  );

  if (!openSession) {
    const createdRegister = await apiCall(request, "/cash/registers", {
      method: "POST",
      token,
      body: {
        code: `E2E-NAV-CAJA-${stamp}`,
        name: `Caja navegador ${stamp}`,
        isActive: true,
      },
    });
    const register = createdRegister.register as JsonObject;

    await apiCall(request, "/cash/sessions/open", {
      method: "POST",
      token,
      body: { cashRegisterId: register.id, openingAmount: 0 },
    });
  }

  return { token, productName };
}

async function iniciarSesionEnNavegador(page: Page) {
  await page.goto("/login");
  await page.getByPlaceholder("Ingresa tu usuario").fill(ADMIN_USER);
  await page.getByPlaceholder("Ingresa tu contraseña").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

test.describe("POS en navegador: venta y anulación", () => {
  test.skip(
    !ADMIN_PASSWORD,
    "Define E2E_ADMIN_PASSWORD (clave del admin DEMO) para ejecutar esta prueba.",
  );

  test("una venta completa desde la interfaz y su anulación", async ({
    page,
    request,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    const { token, productName } = await prepararProductoConStock(request);

    await iniciarSesionEnNavegador(page);

    // 1. Agregar el producto desde el catálogo del POS.
    await page.goto("/pos");
    await page
      .getByPlaceholder("Buscar producto, SKU o código de barras...")
      .fill(productName);

    const card = page
      .locator("article.pos-product")
      .filter({ hasText: productName });
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "Agregar", exact: true }).click();

    // 2. Confirmar la condición de venta (producto de venta libre).
    const conditionDialog = page.getByRole("dialog", {
      name: "Confirmar condición de venta",
    });
    await expect(conditionDialog).toBeVisible();
    await conditionDialog
      .getByRole("button", { name: "Agregar producto" })
      .click();

    // 3. Continuar al pago y confirmar con los valores por defecto (efectivo, boleta).
    await page
      .getByRole("button", { name: /Continuar al pago|Cobrar venta/ })
      .click();
    const checkoutDialog = page.getByRole("dialog", {
      name: /Finalizar venta/,
    });
    await expect(checkoutDialog).toBeVisible();
    await checkoutDialog.getByRole("button", { name: "Guardar", exact: true }).click();

    // 4. El comprobante interno debe mostrarse con un código de venta.
    const receipt = page.getByRole("dialog", {
      name: /Boleta de venta|Comprobante de venta/,
    });
    await expect(receipt).toBeVisible();
    await expect(page.getByText("Venta completada")).toBeVisible();
    const saleLine = await receipt.getByText(/Venta:\s*VTA-/).innerText();
    const saleCode = saleLine.match(/VTA-[0-9A-Za-z-]+/)?.[0];
    expect(saleCode, "código de venta en el comprobante").toBeTruthy();

    await page.getByRole("button", { name: "Cerrar comprobante" }).click();

    // 5. La venta aparece en el listado y se anula desde la interfaz.
    await page.goto("/sales");
    const row = page.getByRole("row", { name: new RegExp(String(saleCode)) });
    await expect(row).toBeVisible();
    await expect(row).toContainText("Completada");
    await row.getByRole("button", { name: "Anular", exact: true }).click();

    const cancelDialog = page.getByRole("dialog", { name: "Anular venta" });
    await expect(cancelDialog).toBeVisible();
    await cancelDialog
      .getByLabel("Motivo de anulación")
      .fill("Anulación desde prueba de navegador");
    await cancelDialog.getByRole("button", { name: "Anular", exact: true }).click();

    await expect(
      page.getByRole("row", { name: new RegExp(String(saleCode)) }),
    ).toContainText("Anulada");

    // 6. Confirmación independiente por API: el estado quedó CANCELLED.
    const sales = await apiCall(request, "/sales?limit=100", { token });
    const sale = asArray(sales.items).find((item) => item.code === saleCode);
    expect(sale?.status, "estado final de la venta").toBe("CANCELLED");

    expect(pageErrors, "errores de JavaScript en la página").toEqual([]);
  });
});
