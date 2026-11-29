import type { McpServer } from "@modelcontextprotocol/server";
import { callBackend } from "../backend/client.js";
import type { InternalIdentity } from "../server/auth.js";
import { fail, ok } from "./shared.js";

export function registerGetMyAccount(server: McpServer, identity: InternalIdentity) {
  server.registerTool(
    "get_my_account",
    {
      title: "Mi cuenta",
      description:
        "Devuelve el perfil del usuario actual: nombre, correo, rol (employee, technician o admin), organización, plan de suscripción con sus límites y su consumo (mensajes de hoy y tickets del mes de la organización). Úsala cuando pregunten quién es el usuario, qué rol o plan tiene o cuánto ha consumido. No recibe parámetros.",
    },
    async () => {
      try {
        return ok(await callBackend(identity, "GET", "/internal/account"));
      } catch (err) {
        return fail(err);
      }
    },
  );
}
