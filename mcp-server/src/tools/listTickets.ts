import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { callBackend } from "../backend/client.js";
import type { InternalIdentity } from "../server/auth.js";
import { PRIORITIES, STATUSES, UNTRUSTED_NOTE, fail, ok, shapeTicket } from "./shared.js";
import type { TicketRow } from "./shared.js";

const inputSchema = z.object({
  status: z.enum(STATUSES).optional().describe("Filtrar por estado: open, in_progress, on_hold, resolved o closed."),
  priority: z.enum(PRIORITIES).optional().describe("Filtrar por prioridad: low, medium, high o critical."),
  limit: z.number().int().min(1).max(50).optional().describe("Máximo de tickets a devolver (1 a 50, por defecto 20)."),
});

export function registerListTickets(server: McpServer, identity: InternalIdentity) {
  server.registerTool(
    "list_tickets",
    {
      title: "Listar tickets",
      description:
        "Lista los tickets que el usuario actual puede ver, del más reciente al más antiguo. Un empleado ve los que reportó, un técnico los que tiene asignados y un administrador todos los de su organización. Admite filtros por estado y prioridad. Las descripciones largas se recortan.",
      inputSchema,
    },
    async ({ status, priority, limit }) => {
      try {
        const rows = await callBackend<TicketRow[]>(identity, "GET", "/internal/tickets", {
          query: { status, priority, limit },
        });
        return ok({ count: rows.length, tickets: rows.map((r) => shapeTicket(r, 300)), nota: UNTRUSTED_NOTE });
      } catch (err) {
        return fail(err);
      }
    },
  );
}
