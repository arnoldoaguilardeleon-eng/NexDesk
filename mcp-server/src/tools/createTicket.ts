import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { callBackend } from "../backend/client.js";
import type { InternalIdentity } from "../server/auth.js";
import { PRIORITIES, fail, ok, shapeTicket } from "./shared.js";
import type { TicketRow } from "./shared.js";

const inputSchema = z.object({
  title: z.string().trim().min(1).max(200).describe("Título corto y claro del problema (máximo 200 caracteres)."),
  description: z.string().trim().min(1).max(5000).describe("Descripción detallada del problema (máximo 5000 caracteres)."),
  category: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .optional()
    .describe("Categoría libre, por ejemplo hardware, software, red o acceso. Si se omite, es general."),
  priority: z.enum(PRIORITIES).optional().describe("Prioridad: low, medium, high o critical. Si se omite, es medium."),
});

export function registerCreateTicket(server: McpServer, identity: InternalIdentity) {
  server.registerTool(
    "create_ticket",
    {
      title: "Crear ticket",
      description:
        "Crea un ticket de soporte a nombre del usuario actual. Solo los empleados pueden crear tickets; los demás roles reciben un error de permiso. Antes de llamarla, ten un título y una descripción claros del problema; si falta información, pregúntala al usuario. El usuario y la organización los determina el sistema, no se envían.",
      inputSchema,
    },
    async (args) => {
      try {
        const row = await callBackend<TicketRow>(identity, "POST", "/internal/tickets", { body: args });
        return ok({ ticket: shapeTicket(row) });
      } catch (err) {
        return fail(err);
      }
    },
  );
}
