import "dotenv/config";
import { defineConfig } from "prisma/config";

// Las migraciones usan el usuario dueño de las tablas (13.1). La app usa DATABASE_URL.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DATABASE_URL_MIGRATE ?? process.env.DATABASE_URL ?? "",
  },
});
