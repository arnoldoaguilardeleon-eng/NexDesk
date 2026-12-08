import type { McpServer } from "@modelcontextprotocol/server";
import { callBackend } from "../backend/client.js";
import type { InternalIdentity } from "../server/auth.js";
import { fail, ok } from "./shared.js";

export function registerGetTicketStats(server: McpServer, identity: InternalIdentity) {
  server.registerTool(
    "get_ticket_stats",
    {
      title: "Estadísticas de tickets",
      description:
        "Devuelve métricas de soporte: totales, tickets por estado y prioridad, tiempo promedio de resolución en horas, actividad de los últimos 30 días, el cumplimiento de SLA (vencidos, en riesgo y tickets que requieren atención) y, para administradores, la carga activa por técnico. Cubre solo los tickets que el usuario puede ver (administrador: toda la organización; técnico: los asignados; empleado: los suyos). Úsala para preguntas como cómo va el soporte o cuántos tickets hay abiertos. No recibe parámetros.",
    },
    async () => {
      try {
        return ok(await callBackend(identity, "GET", "/internal/stats"));
      } catch (err) {
        return fail(err);
      }
    },
  );
}
