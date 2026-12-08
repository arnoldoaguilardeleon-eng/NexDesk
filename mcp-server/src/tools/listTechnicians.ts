import type { McpServer } from "@modelcontextprotocol/server";
import { callBackend } from "../backend/client.js";
import type { InternalIdentity } from "../server/auth.js";
import { fail, ok } from "./shared.js";

interface TechnicianRow {
  id: string;
  full_name: string;
}

export function registerListTechnicians(server: McpServer, identity: InternalIdentity) {
  server.registerTool(
    "list_technicians",
    {
      title: "Listar técnicos",
      description:
        "Lista los técnicos de la organización (id y nombre) para poder asignarles tickets con assign_ticket. Solo los administradores pueden usarla.",
      inputSchema: {},
    },
    async () => {
      try {
        const rows = await callBackend<TechnicianRow[]>(identity, "GET", "/internal/technicians");
        return ok({ count: rows.length, technicians: rows.map((r) => ({ id: r.id, name: r.full_name })) });
      } catch (err) {
        return fail(err);
      }
    },
  );
}
