import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    environment: "node",
    // Las pruebas de integración comparten una base de datos: se corren en serie.
    fileParallelism: false,
    // Las fotos se procesan con sharp de verdad: en las máquinas de GitHub (2 núcleos) tardan más de 5 s.
    testTimeout: 20_000,
    alias: {
      // "server-only" solo protege del bundle del navegador; en las pruebas no aplica.
      "server-only": fileURLToPath(new URL("./tests/vacio.ts", import.meta.url)),
    },
    env: {
      TZ: "America/Mexico_City",
      APP_TIMEZONE: "America/Mexico_City",
    },
  },
});
