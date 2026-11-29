import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { env } from "../src/config/env.js";

/**
 * Prueba de las 4 herramientas MCP con los 3 roles, SIN IA. Requiere el backend y el servidor MCP en marcha.
 * Uso: tsx --env-file=.env scripts/test-tools.ts <token empleado> <token técnico> <token admin> [--create]
 * Con --create se crea UN ticket real como empleado (sin la bandera no se crea ninguno).
 */
const url = `http://127.0.0.1:${env.PORT}/mcp`;
const [emp, tec, adm] = process.argv.slice(2, 5);
const create = process.argv.includes("--create");
if (!emp || !tec || !adm) {
  console.error("Uso: tsx --env-file=.env scripts/test-tools.ts <token empleado> <token técnico> <token admin> [--create]");
  process.exit(1);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;
let failures = 0;
function check(label: string, passed: boolean, detail = "") {
  console.log(`${passed ? "OK    " : "FALLA "} ${label}${detail ? ": " + detail : ""}`);
  if (!passed) failures++;
}

async function withClient<T>(token: string, fn: (c: Client) => Promise<T>): Promise<T> {
  const client = new Client({ name: "nexdesk-tools-test", version: "0.1.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { authProvider: { token: async () => token } }));
  try {
    return await fn(client);
  } finally {
    await client.close();
  }
}

async function call(token: string, name: string, args: Record<string, unknown> = {}) {
  return withClient(token, async (c) => {
    const res = await c.callTool({ name, arguments: args });
    const first = res.content[0];
    const text = first && first.type === "text" ? first.text : "";
    let json: Json = {};
    try {
      json = JSON.parse(text) as Json;
    } catch {
      /* los errores son texto plano */
    }
    return { isError: res.isError === true, text, json };
  });
}

async function directCount(token: string) {
  const res = await fetch(`${env.BACKEND_URL}/internal/tickets?limit=50`, { headers: { Authorization: `Bearer ${token}` } });
  return ((await res.json()) as unknown[]).length;
}

const roles: Array<[string, string]> = [
  ["employee", emp],
  ["technician", tec],
  ["admin", adm],
];

console.log("== Descubrimiento ==");
await withClient(emp, async (c) => {
  const { tools } = await c.listTools();
  const names = tools.map((t) => t.name).sort();
  check("tools/list publica las 4 herramientas", names.join(",") === "create_ticket,get_conversation_history,get_my_account,list_tickets", names.join(", "));
  const forbidden = /^(user_?id|organization_?id|org_?id|role|reported_?by)$/i;
  for (const t of tools) {
    const props = Object.keys((t.inputSchema as { properties?: Record<string, unknown> }).properties ?? {});
    const bad = props.filter((p) => forbidden.test(p));
    check(`${t.name}: ningún parámetro de identidad`, bad.length === 0, props.join(", ") || "(sin parámetros)");
  }
});

console.log("\n== get_my_account (PostgreSQL) ==");
for (const [role, token] of roles) {
  const r = await call(token, "get_my_account");
  check(`rol ${role}`, !r.isError && r.json.role === role, `role=${r.json.role} org=${r.json.organization?.name}`);
}

console.log("\n== list_tickets (PostgreSQL) ==");
const counts: Record<string, number> = {};
for (const [role, token] of roles) {
  const r = await call(token, "list_tickets", { limit: 50 });
  const direct = await directCount(token);
  counts[role] = r.json.count;
  check(`${role}: coincide con el endpoint interno`, !r.isError && r.json.count === direct, `herramienta=${r.json.count} backend=${direct}`);
}
check("el admin ve al menos tantos como el empleado y el técnico", counts.admin >= counts.employee && counts.admin >= counts.technician, JSON.stringify(counts));
const open = await call(adm, "list_tickets", { status: "open", limit: 50 });
check("filtro status=open", !open.isError && open.json.tickets.every((t: Json) => t.status === "open"), `${open.json.count} tickets`);
const high = await call(adm, "list_tickets", { priority: "high", limit: 50 });
check("filtro priority=high", !high.isError && high.json.tickets.every((t: Json) => t.priority === "high"), `${high.json.count} tickets`);
const badStatus = await call(emp, "list_tickets", { status: "no-existe" });
check("estado inválido -> error de herramienta", badStatus.isError);

console.log("\n== create_ticket (PostgreSQL) ==");
for (const [role, token] of roles.filter(([r]) => r !== "employee")) {
  const r = await call(token, "create_ticket", { title: "Intento no permitido", description: "No debe crearse" });
  check(`${role} no puede crear (403 del backend)`, r.isError && r.text.includes("empleados"), r.text);
}
const empty = await call(emp, "create_ticket", { title: "", description: "x" });
check("título vacío -> error de herramienta", empty.isError, empty.text.slice(0, 90));
if (create) {
  const made = await call(emp, "create_ticket", {
    title: "Ticket de prueba de herramientas MCP",
    description: "Creado por scripts/test-tools.ts con el rol employee",
    priority: "low",
  });
  check("employee crea un ticket", !made.isError && made.json.ticket?.number > 0 && made.json.ticket?.status === "open", `número ${made.json.ticket?.number}`);
  const mine = await call(emp, "list_tickets", { limit: 50 });
  check("el ticket nuevo aparece en su lista", mine.json.tickets.some((t: Json) => t.number === made.json.ticket?.number));
} else {
  console.log("(creación omitida: usa --create para crear un ticket real como empleado)");
}

console.log("\n== get_conversation_history (MongoDB) ==");
const empList = await call(emp, "get_conversation_history");
const admList = await call(adm, "get_conversation_history");
check("empleado lista sus conversaciones", !empList.isError && empList.json.count >= 1, `${empList.json.count}`);
check("admin lista sus conversaciones", !admList.isError && admList.json.count >= 1, `${admList.json.count}`);
const ownId: string | undefined = empList.json.conversations?.[0]?.id;
const otherId: string | undefined = admList.json.conversations?.[0]?.id;
if (ownId) {
  const msgs = await call(emp, "get_conversation_history", { conversationId: ownId });
  check("empleado lee los mensajes de su conversación", !msgs.isError && msgs.json.count >= 1, `${msgs.json.count} mensajes`);
}
if (otherId) {
  const foreign = await call(emp, "get_conversation_history", { conversationId: otherId });
  check("empleado no lee la conversación del admin", foreign.isError && foreign.text.includes("no encontrada"), foreign.text);
  const foreignTec = await call(tec, "get_conversation_history", { conversationId: otherId });
  check("técnico no lee la conversación del admin", foreignTec.isError && foreignTec.text.includes("no encontrada"), foreignTec.text);
}
const badId = await call(emp, "get_conversation_history", { conversationId: "no-es-un-id" });
check("id inválido -> error de herramienta", badId.isError, badId.text.slice(0, 90));

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS PASARON" : `\n${failures} PRUEBA(S) FALLARON`);
process.exit(failures === 0 ? 0 : 1);
