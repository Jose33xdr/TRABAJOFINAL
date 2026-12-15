import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.{test,spec}.ts"],
    exclude: ["node_modules", "dist"],
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "text"],
      include: ["src/**/*.ts"],
      exclude: [
        "src/**/*.test.ts",
        "src/**/*.d.ts",
        "src/server.ts",
        "src/config/env.ts",
      ],
      // Piso de regresión: la cobertura actual es baja (sin pruebas de
      // integración), pero no debe bajar de estos valores.
      thresholds: {
        statements: 20,
        branches: 13,
        functions: 16,
        lines: 20,
      },
    },
  },
});
