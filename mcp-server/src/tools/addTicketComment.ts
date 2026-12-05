import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { callBackend } from "../backend/client.js";
import type { InternalIdentity } from "../server/auth.js";
import { fail, ok, shapeComment } from "./shared.js";
import type { CommentRow } from "./shared.js";

const inputSchema = z.object({
  ticketId: z.string().uuid().describe("Id (UUID) del ticket, tal como lo devuelve list_tickets."),
  body: z.string().trim().min(1).max(2000).describe("Texto del comentario (1 a 2000 caracteres)."),
});

export function registerAddTicketComment(server: McpServer, identity: InternalIdentity) {
  server.registerTool(
    "add_ticket_comment",
    {
      title: "Agregar comentario a un ticket",
      description:
        "Agrega un comentario, a nombre del usuario actual, a un ticket que pueda ver: un empleado en los que reportó, un técnico en los que tiene asignados y un administrador en los de su organización. No cambia el estado ni la asignación del ticket. Confirma el texto con el usuario si no lo dio explícitamente. El autor lo determina el sistema, no se envía.",
      inputSchema,
    },
    async ({ ticketId, body }) => {
      try {
        const row = await callBackend<CommentRow & { ticket_id: string }>(
          identity,
          "POST",
          `/internal/tickets/${ticketId}/comments`,
          { body: { body } },
        );
        return ok({ ticketId: row.ticket_id, comment: shapeComment(row) });
      } catch (err) {
        return fail(err);
      }
    },
  );
}
