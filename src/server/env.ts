import { z } from "zod";

/**
 * Variables de entorno validadas (DECISIONES D2). Si falta una obligatoria, la app no arranca
 * y dice cuál. Nunca se imprimen los valores.
 */

const hex64 = z
  .string()
  .regex(/^[0-9a-fA-F]{64}$/, "debe ser de 64 caracteres hexadecimales (32 bytes); genérala con: openssl rand -hex 32");

const vacioComoIndefinido = (v: unknown) => (v === "" ? undefined : v);

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  TZ: z.literal("America/Mexico_City"),
  APP_TIMEZONE: z.literal("America/Mexico_City"),
  SITE_URL: z.url(),

  DATABASE_URL: z.string().startsWith("postgres"),
  REDIS_URL: z.string().startsWith("redis"),

  SESSION_SECRET: hex64,
  ENCRYPTION_KEY: hex64,

  STORAGE_PATH: z.string().min(1),

  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number().int().positive(),
  SMTP_USER: z.preprocess(vacioComoIndefinido, z.string().optional()),
  SMTP_PASS: z.preprocess(vacioComoIndefinido, z.string().optional()),
  SMTP_SECURE: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  SMTP_FROM: z.string().min(3),
  // Envío diario del boletín a las 7:00 (16.2). "false" en el entorno de pruebas (13.2: staging no envía boletín).
  BOLETIN_ENVIO: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),

  ADMIN_EMAIL: z.preprocess(vacioComoIndefinido, z.email().optional()),

  ANTHROPIC_API_KEY: z.preprocess(vacioComoIndefinido, z.string().optional()),
  AI_MODEL_WRITER: z.string().default("claude-sonnet-5-5"),
  AI_MODEL_LIGHT: z.string().default("claude-haiku-5-5"),
  AI_MONTHLY_BUDGET_USD: z.coerce.number().nonnegative().default(20),

  // AdSense (10.6): la cuenta "ca-pub-…". Sin ella no se dibuja AdSense, la CSP no abre los dominios de Google
  // y no aparece el aviso de cookies.
  ADSENSE_CLIENTE: z.preprocess(vacioComoIndefinido, z.string().regex(/^ca-pub-\d{10,20}$/).optional()),

  // IndexNow (14.4): opcional; sin ella, la clave se deriva de SESSION_SECRET.
  INDEXNOW_KEY: z.preprocess(vacioComoIndefinido, z.string().regex(/^[a-zA-Z0-9-]{8,128}$/).optional()),
  TELEGRAM_BOT_TOKEN: z.preprocess(vacioComoIndefinido, z.string().optional()),
  TELEGRAM_CHAT_ID: z.preprocess(vacioComoIndefinido, z.string().optional()),
  SENTRY_DSN: z.preprocess(vacioComoIndefinido, z.url().optional()),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const lista = result.error.issues
      .map((i) => `  - ${i.path.join(".") || "(raíz)"}: ${i.message}`)
      .join("\n");
    throw new Error(`Variables de entorno inválidas o faltantes:\n${lista}`);
  }
  return result.data;
}

let cache: Env | undefined;

/** Lee y valida el entorno una sola vez por proceso. */
export function env(): Env {
  cache ??= parseEnv(process.env);
  return cache;
}

export function iaConfigurada(): boolean {
  return Boolean(env().ANTHROPIC_API_KEY);
}
