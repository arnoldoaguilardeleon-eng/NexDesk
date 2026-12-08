import "dotenv/config";
import { z } from "zod";

// En .env, `AI_API_KEY=` llega como cadena vacía. Se trata como "no definido".
const blankAsUndefined = <T extends z.ZodType>(schema: T) => z.preprocess((v) => (v === "" ? undefined : v), schema);

const schema = z.object({
  PORT: z.coerce.number().default(3000),
  SUPABASE_URL: z.string().url(),
  SUPABASE_ANON_KEY: z.string().min(1),
  DATABASE_URL: z.string().min(1),
  FRONTEND_ORIGIN: z.string().url(),
  MONGODB_URI: z.string().min(1),
  MONGODB_DB: z.string().default("nexdesk"),
  MCP_INTERNAL_JWT_SECRET: z.string().min(32, "Debe tener al menos 32 caracteres"),
  MCP_SERVER_URL: z.string().url(),
  // IA. La clave es opcional para poder arrancar y probar con el proveedor falso; el adaptador real
  // exige la clave al usarse. AI_MODEL vacío = el modelo por defecto del adaptador.
  AI_PROVIDER: blankAsUndefined(z.enum(["gemini", "mistral"]).default("gemini")),
  AI_MODEL: blankAsUndefined(z.string().min(1).optional()),
  AI_API_KEY: blankAsUndefined(z.string().min(1).optional()),
  STRIPE_SECRET_KEY: blankAsUndefined(z.string().min(1).optional()),
  STRIPE_WEBHOOK_SECRET: blankAsUndefined(z.string().min(1).optional()),
  STRIPE_PRO_PRICE_ID: blankAsUndefined(z.string().min(1).optional()),
  // Solo para que un administrador cree cuentas de miembros (POST /members). Nunca debe llegar al frontend.
  SUPABASE_SERVICE_ROLE_KEY: blankAsUndefined(z.string().min(1).optional()),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("Variables inválidas o faltantes:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;