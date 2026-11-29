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
      "listTools devuelve las 4 herramientas",
      names.join(",") === "create_ticket,get_conversation_history,get_my_account,list_tickets",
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