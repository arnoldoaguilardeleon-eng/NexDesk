import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { callBackend } from "../backend/client.js";
import type { InternalIdentity } from "../server/auth.js";
import { STATUSES, fail, ok, shapeTicket } from "./shared.js";
import type { TicketRow } from "./shared.js";

const inputSchema = z.object({
  ticketId: z.string().uuid().describe("Id (UUID) del ticket, tal como lo devuelve list_tickets."),
  status: z.enum(STATUSES).describe("Nuevo estado: open, in_progress, on_hold, resolved o closed."),
});

export function registerUpdateTicketStatus(server: McpServer, identity: InternalIdentity) {
  server.registerTool(
    "update_ticket_status",
    {
      title: "Cambiar el estado de un ticket",
      description:
        "Cambia el estado de un ticket. Un administrador puede hacerlo en cualquier ticket de su organización y un técnico solo en los que tiene asignados; los empleados no pueden. Confirma con el usuario el ticket y el estado si no los dio explícitamente. El cambio queda registrado en el historial.",
      inputSchema,
    },
    async ({ ticketId, status }) => {
      try {
        const row = await callBackend<TicketRow>(identity, "POST", `/internal/tickets/${ticketId}/status`, {
          body: { status },
        });
        return ok({ ticket: shapeTicket(row) });
      } catch (err) {
        return fail(err);
      }
    },
  );
}
