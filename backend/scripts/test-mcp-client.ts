import { pool } from "../src/database/pg.js";
import { withMcpClient } from "../src/mcp/client.js";

/**
 * Prueba del cliente MCP del backend, SIN IA.
 * Requiere en marcha: el servidor MCP (:4000) y el backend (:3000), porque las herramientas
 * llaman a los endpoints /internal del backend.
 * Uso (desde backend/): npm run test:mcp
 */
const USERS = [
  { role: "employee", email: "empleado@test.com" },
  { role: "technician", email: "tecnico@test.com" },
  { role: "admin", email: "admin@test.com" },
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;
interface Identity {
  userId: string;
  organizationId: string;
}

/** Con --create se crea UN ticket real como empleado; sin la bandera no se crea ninguno. */
const CREATE = process.argv.includes("--create");

let failures = 0;
function check(label: string, passed: boolean, detail = "") {
  console.log(`${passed ? "OK    " : "FALLA "} ${label}${detail ? ": " + detail : ""}`);
  if (!passed) failures++;
}

/** Misma consulta que scripts/mint-internal-token.ts: identidad a partir del correo de prueba. */
async function identityOf(email: string): Promise<Identity> {
  const { rows } = await pool.query(
    `select u.id as user_id, om.organization_id
       from users u join organization_members om on om.user_id = u.id
      where u.email = $1 order by om.organization_id limit 1`,
    [email],
  );
  if (rows.length === 0) throw new Error(`Usuario de prueba no encontrado: ${email}`);
  return { userId: rows[0].user_id, organizationId: rows[0].organization_id };
}

async function callTool(identity: Identity, name: string, args: Record<string, unknown> = {}) {
  return withMcpClient(identity, async (client) => {
    const res = await client.callTool({ name, arguments: args });
    const first = res.content[0];
    const text = first && first.type === "text" ? first.text : "";
    let json: Json = {};
    try {
      json = JSON.parse(text) as Json;
    } catch {
      /* los errores de herramienta vienen como texto plano */
    }
    return { isError: res.isError === true, text, json };
  });
}

async function main() {
  const ids: Record<string, Identity> = {};
  for (const u of USERS) ids[u.role] = await identityOf(u.email);

  console.log("== Descubrimiento ==");
  await withMcpClient(ids.employee, async (client) => {
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name).sort();
    check(
      "listTools devuelve las 10 herramientas",
      names.join(",") === "add_ticket_comment,assign_ticket,create_ticket,get_conversation_history,get_my_account,get_ticket_details,get_ticket_stats,list_technicians,list_tickets,update_ticket_status",
      names.join(", "),
    );
  });

  console.log("\n== get_my_account ==");
  for (const u of USERS) {
    const r = await callTool(ids[u.role], "get_my_account");
    check(`rol ${u.role}`, !r.isError && r.json.role === u.role, `role=${r.json.role}`);
  }

  console.log("\n== list_tickets ==");
  const counts: Record<string, number> = {};
  for (const u of USERS) {
    const r = await callTool(ids[u.role], "list_tickets", { limit: 50 });
    counts[u.role] = r.json.count;
    check(`${u.role} lista sin error`, !r.isError && typeof r.json.count === "number", `${r.json.count} tickets`);
  }
  check(
    "el admin ve al menos tantos tickets como el empleado y el técnico",
    counts.admin >= counts.employee && counts.admin >= counts.technician,
    JSON.stringify(counts),
  );

  console.log("\n== create_ticket ==");
  for (const u of USERS.filter((x) => x.role !== "employee")) {
    const r = await callTool(ids[u.role], "create_ticket", {
      title: "Intento no permitido",
      description: "No debe crearse",
    });
    check(`${u.role} no puede crear`, r.isError && r.text.startsWith("Sin permiso"), r.text);
  }
  const empty = await callTool(ids.employee, "create_ticket", { title: "", description: "x" });
  check("título vacío -> error de herramienta", empty.isError, empty.text.slice(0, 90));
  if (CREATE) {
    const made = await callTool(ids.employee, "create_ticket", {
      title: "Ticket de prueba del cliente MCP del backend",
      description: "Creado por scripts/test-mcp-client.ts con el rol employee",
      priority: "low",
    });
    check(
      "employee crea un ticket",
      !made.isError && made.json.ticket?.number > 0 && made.json.ticket?.status === "open",
      `número ${made.json.ticket?.number}`,
    );
    const mine = await callTool(ids.employee, "list_tickets", { limit: 50 });
    check(
      "el ticket nuevo aparece en su lista",
      mine.json.tickets.some((t: Json) => t.number === made.json.ticket?.number),
    );
  } else {
    console.log("(creación omitida: usa --create para crear UN ticket real como empleado)");
  }

  console.log("\n== get_conversation_history (MongoDB) ==");
  const empList = await callTool(ids.employee, "get_conversation_history");
  const admList = await callTool(ids.admin, "get_conversation_history");
  check("empleado lista sus conversaciones", !empList.isError && empList.json.count >= 1, `${empList.json.count}`);
  check("admin lista sus conversaciones", !admList.isError && admList.json.count >= 1, `${admList.json.count}`);
  const ownId: string | undefined = empList.json.conversations?.[0]?.id;
  const otherId: string | undefined = admList.json.conversations?.[0]?.id;
  if (ownId) {
    const msgs = await callTool(ids.employee, "get_conversation_history", { conversationId: ownId });
    check("empleado lee los mensajes de su conversación", !msgs.isError && msgs.json.count >= 1, `${msgs.json.count} mensajes`);
  }
  if (otherId) {
    const foreign = await callTool(ids.employee, "get_conversation_history", { conversationId: otherId });
    check("empleado no lee la conversación del admin", foreign.isError && foreign.text.includes("no encontrada"), foreign.text);
  }
  const badId = await callTool(ids.employee, "get_conversation_history", { conversationId: "no-es-un-id" });
  check("id inválido -> error de herramienta", badId.isError, badId.text.slice(0, 90));

  console.log(failures === 0 ? "\nTODAS LAS PRUEBAS PASARON" : `\n${failures} PRUEBA(S) FALLARON`);
}

main()
  .catch((err) => {
    console.error("ERROR:", err instanceof Error ? err.message : err);
    failures++;
  })
  .finally(async () => {
    await pool.end();
    process.exit(failures === 0 ? 0 : 1);
  });