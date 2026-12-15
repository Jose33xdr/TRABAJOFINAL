import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL ?? "http://127.0.0.1:5173";
const apiURL = process.env.E2E_API_URL ?? "http://127.0.0.1:3100/api";

// Playwright exige un Record<string, string>; process.env admite undefined.
const serverEnv: Record<string, string> = {};
for (const [key, value] of Object.entries(process.env)) {
  if (value !== undefined) serverEnv[key] = value;
}
// El frontend debe apuntar a la API DEMO, no al backend local por defecto.
serverEnv.VITE_API_URL = apiURL;

export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  /*
   * Solo se inicia el frontend. El backend debe estar corriendo con las
   * variables de la base DEMO: la prueba no debe arrancarlo por su cuenta para
   * no apuntar nunca a la base compartida por accidente.
   */
  webServer: [
    {
      command: "npm run dev -- --port 5173 --host 127.0.0.1",
      url: baseURL,
      reuseExistingServer: true,
      timeout: 120_000,
      env: serverEnv,
    },
  ],
});
