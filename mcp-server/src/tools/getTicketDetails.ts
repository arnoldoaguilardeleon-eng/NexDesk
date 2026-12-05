import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { callBackend } from "../backend/client.js";
import type { InternalIdentity } from "../server/auth.js";
import { UNTRUSTED_NOTE, fail, ok, shapeComment, shapeTicket } from "./shared.js";
import type { TicketDetailsRow } from "./shared.js";

const inputSchema = z.object({
  ticketId: z.string().uuid().describe("Id (UUID) del ticket, tal como lo devuelve list_tickets."),
});

export function registerGetTicketDetails(server: McpServer, identity: InternalIdentity) {
  server.registerTool(
    "get_ticket_details",
    {
      title: "Detalle de un ticket",
      description:
        "Devuelve el detalle completo de un ticket: título, descripción, prioridad, estado, fechas, solicitante, técnico asignado y sus comentarios en orden cronológico. Solo funciona con tickets que el usuario puede ver: un empleado los que reportó, un técnico los que tiene asignados y un administrador los de su organización. Si el ticket no existe o no es visible, responde que no se encontró. Para conocer el id usa primero list_tickets.",
      inputSchema,
    },
    async ({ ticketId }) => {
      try {
        const row = await callBackend<TicketDetailsRow>(identity, "GET", `/internal/tickets/${ticketId}`);
        return ok({
          ticket: { ...shapeTicket(row), requester: row.reporter_name, assignee: row.assignee_name },
          comments: row.comments.map(shapeComment),
          nota: UNTRUSTED_NOTE,
        });
      } catch (err) {
        return fail(err);
      }
    },
  );
}
