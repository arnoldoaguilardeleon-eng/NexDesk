import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { callBackend } from "../backend/client.js";
import type { InternalIdentity } from "../server/auth.js";
import { fail, ok, shapeTicket } from "./shared.js";
import type { TicketRow } from "./shared.js";

const inputSchema = z.object({
  ticketId: z.string().uuid().describe("Id (UUID) del ticket, tal como lo devuelve list_tickets."),
  technicianId: z
    .string()
    .uuid()
    .nullable()
    .describe("Id (UUID) del técnico, tal como lo devuelve list_technicians. null para quitar la asignación."),
});

export function registerAssignTicket(server: McpServer, identity: InternalIdentity) {
  server.registerTool(
    "assign_ticket",
    {
      title: "Asignar un ticket a un técnico",
      description:
        "Asigna un ticket a un técnico de la organización, o quita la asignación con technicianId null. Solo los administradores pueden usarla. Primero consulta list_technicians para obtener el id del técnico y confirma con el usuario a quién asignar si hay ambigüedad.",
      inputSchema,
    },
    async ({ ticketId, technicianId }) => {
      try {
        const row = await callBackend<TicketRow>(identity, "POST", `/internal/tickets/${ticketId}/assign`, {
          body: { assigneeId: technicianId },
        });
        return ok({ ticket: shapeTicket(row) });
      } catch (err) {
        return fail(err);
      }
    },
  );
}
