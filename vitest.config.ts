import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    env: {
      TZ: "America/Mexico_City",
      APP_TIMEZONE: "America/Mexico_City",
    },
  },
});
