import { z } from "zod";

const schema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  BACKEND_URL: z.string().url(),
  MCP_INTERNAL_JWT_SECRET: z.string().min(32, "Debe tener al menos 32 caracteres"),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const detalle = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
  console.error("Variables de entorno inválidas:", detalle);
  process.exit(1);
}

export const env = parsed.data;
