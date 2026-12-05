import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { env } from "../src/config/env.js";

/**
 * Prueba de las 6 herramientas MCP con los 3 roles, SIN IA. Requiere el backend y el servidor MCP en marcha.
 * Uso: tsx --env-file=.env scripts/test-tools.ts <token empleado> <token técnico> <token admin> [--create] [--foreign=<uuid>]
 * Con --create se crea UN ticket real como empleado y se le agregan comentarios reales (sin la bandera no se
 * crea ni comenta nada). Con --foreign=<uuid> (id del ticket de "Otra Corp" del seed) se prueba el aislamiento
 * entre organizaciones.
 * Con --assigned=<uuid> (ticket asignado al técnico del token) se ejecuta SOLO la prueba de que ese técnico puede
 * comentarlo, y el script termina. Guarda UN comentario real. No se combina con --create.
 */
const url = `http://127.0.0.1:${env.PORT}/mcp`;
const [emp, tec, adm] = process.argv.slice(2, 5);
const create = process.argv.includes("--create");
const foreignId = process.argv.find((a) => a.startsWith("--foreign="))?.slice("--foreign=".length);
const assignedArg = process.argv.find((a) => a === "--assigned" || a.startsWith("--assigned="));
const assignedId = assignedArg?.slice("--assigned=".length);
let madeId: string | undefined;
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

/** Prueba aislada: el técnico comenta un ticket que sí tiene asignado. Solo escribe si las comprobaciones previas pasan. */
async function testAssignedComment(token: string, ticketId: string) {
  console.log("== add_ticket_comment: técnico en un ticket asignado ==");
  const account = await call(token, "get_my_account");
  const name: string | undefined = account.json.user?.fullName;
  check("el token es de un técnico", !account.isError && account.json.role === "technician" && !!name, `${account.json.user?.email} role=${account.json.role}`);
  if (failures > 0) return;

  const before = await call(token, "get_ticket_details", { ticketId });
  check(
    "el ticket es visible y está asignado a este técnico",
    !before.isError && before.json.ticket?.id === ticketId && before.json.ticket?.assignee === name,
    before.isError ? before.text : `#${before.json.ticket?.number} ${before.json.ticket?.title} (${before.json.ticket?.status})`,
  );
  if (failures > 0) return;

  const body = `Prueba de comentario del técnico asignado (test-tools) ${new Date().toISOString()}`;
  const added = await call(token, "add_ticket_comment", { ticketId, body });
  const commentId: string | undefined = added.json.comment?.id;
  check(
    "add_ticket_comment responde correctamente",
    !added.isError && !!commentId && added.json.ticketId === ticketId && added.json.comment?.body === body,
    added.isError ? added.text : `comentario ${commentId}`,
  );
  if (failures > 0) return;

  const after = await call(token, "get_ticket_details", { ticketId });
  const found: Json | undefined = (after.json.comments ?? []).find((c: Json) => c.id === commentId);
  check("el comentario aparece en get_ticket_details", !after.isError && found?.body === body, found?.body ?? after.text.slice(0, 90));
  check(
    "el autor es el técnico autenticado",
    found?.author === name && found?.authorRole === "technician",
    `autor=${found?.author} rol=${found?.authorRole}`,
  );
}

if (assignedArg) {
  if (!assignedId || create) {
    console.error("Usa --assigned=<uuid> y sin --create.");
    process.exit(1);
  }
  await testAssignedComment(tec, assignedId);
  console.log(failures === 0 ? "\nPRUEBA DEL TÉCNICO ASIGNADO: PASÓ" : `\n${failures} PRUEBA(S) FALLARON`);
  process.exit(failures === 0 ? 0 : 1);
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
  check(
    "tools/list publica exactamente las 6 herramientas",
    names.join(",") === "add_ticket_comment,create_ticket,get_conversation_history,get_my_account,get_ticket_details,list_tickets",
    names.join(", "),
  );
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
  madeId = made.json.ticket?.id;
  const mine = await call(emp, "list_tickets", { limit: 50 });
  check("el ticket nuevo aparece en su lista", mine.json.tickets.some((t: Json) => t.number === made.json.ticket?.number));
} else {
  console.log("(creación omitida: usa --create para crear un ticket real como empleado)");
}

console.log("\n== get_ticket_details (PostgreSQL) ==");
const visible: Record<string, Json[]> = {};
for (const [role, token] of roles) visible[role] = (await call(token, "list_tickets", { limit: 50 })).json.tickets ?? [];
const ghost = "00000000-0000-4000-8000-000000000000";
for (const [role, token] of roles) {
  const first = visible[role][0];
  if (!first) {
    console.log(`(${role}: sin tickets visibles, se omite la prueba de detalle)`);
    continue;
  }
  const d = await call(token, "get_ticket_details", { ticketId: first.id });
  check(`${role} ve el detalle de un ticket visible`, !d.isError && d.json.ticket?.id === first.id && Array.isArray(d.json.comments), `#${d.json.ticket?.number}`);
}
const notEmployee = visible.admin.find((t) => !visible.employee.some((e) => e.id === t.id));
const notTechnician = visible.admin.find((t) => !visible.technician.some((e) => e.id === t.id));
if (notEmployee) {
  const r = await call(emp, "get_ticket_details", { ticketId: notEmployee.id });
  check("empleado no ve un ticket que no reportó (404)", r.isError && r.text.includes("no encontrado"), r.text);
}
if (notTechnician) {
  const r = await call(tec, "get_ticket_details", { ticketId: notTechnician.id });
  check("técnico no ve un ticket que no tiene asignado (404)", r.isError && r.text.includes("no encontrado"), r.text);
}
for (const [role, token] of roles) {
  const r = await call(token, "get_ticket_details", { ticketId: ghost });
  check(`${role}: ticket inexistente -> 404`, r.isError && r.text.includes("no encontrado"), r.text);
}
const badTicketId = await call(emp, "get_ticket_details", { ticketId: "no-es-uuid" });
check("uuid inválido -> error de herramienta", badTicketId.isError, badTicketId.text.slice(0, 90));
if (foreignId) {
  for (const [role, token] of roles) {
    const r = await call(token, "get_ticket_details", { ticketId: foreignId });
    check(`${role}: ticket de otra organización -> 404`, r.isError && r.text.includes("no encontrado"), r.text);
  }
} else {
  console.log("(aislamiento entre organizaciones omitido: usa --foreign=<uuid del ticket de Otra Corp>)");
}

console.log("\n== add_ticket_comment (PostgreSQL) ==");
const emptyComment = await call(emp, "add_ticket_comment", { ticketId: visible.employee[0]?.id ?? ghost, body: "   " });
check("comentario vacío -> error de herramienta", emptyComment.isError, emptyComment.text.slice(0, 90));
const longComment = await call(emp, "add_ticket_comment", { ticketId: visible.employee[0]?.id ?? ghost, body: "x".repeat(2001) });
check("comentario de más de 2000 caracteres -> error", longComment.isError, longComment.text.slice(0, 90));
const badCommentId = await call(emp, "add_ticket_comment", { ticketId: "no-es-uuid", body: "hola" });
check("uuid inválido -> error de herramienta", badCommentId.isError, badCommentId.text.slice(0, 90));
for (const [role, token] of roles) {
  const r = await call(token, "add_ticket_comment", { ticketId: ghost, body: "No debe guardarse" });
  check(`${role}: comentar un ticket inexistente -> 404`, r.isError && r.text.includes("no encontrado"), r.text);
}
if (notEmployee) {
  const r = await call(emp, "add_ticket_comment", { ticketId: notEmployee.id, body: "No debe guardarse" });
  check("empleado no puede comentar un ticket ajeno (404)", r.isError && r.text.includes("no encontrado"), r.text);
}
if (foreignId) {
  const r = await call(adm, "add_ticket_comment", { ticketId: foreignId, body: "No debe guardarse" });
  check("admin no puede comentar un ticket de otra organización (404)", r.isError && r.text.includes("no encontrado"), r.text);
}
if (create && madeId) {
  const c1 = await call(emp, "add_ticket_comment", { ticketId: madeId, body: "Comentario de prueba del empleado (test-tools)" });
  check("employee comenta su propio ticket", !c1.isError && c1.json.comment?.body?.startsWith("Comentario de prueba"), c1.text.slice(0, 90));
  const c2 = await call(adm, "add_ticket_comment", { ticketId: madeId, body: "Comentario de prueba del admin (test-tools)" });
  check("admin comenta un ticket de su organización", !c2.isError && c2.json.comment?.authorRole === "admin", c2.text.slice(0, 90));
  const c3 = await call(tec, "add_ticket_comment", { ticketId: madeId, body: "No debe guardarse" });
  check("técnico no puede comentar un ticket que no tiene asignado (404)", c3.isError && c3.text.includes("no encontrado"), c3.text);
  const det = await call(emp, "get_ticket_details", { ticketId: madeId });
  const bodies: string[] = (det.json.comments ?? []).map((c: Json) => c.body);
  check("el detalle muestra los 2 comentarios en orden", bodies.length === 2 && bodies[0].includes("empleado") && bodies[1].includes("admin"), JSON.stringify(bodies));
  check("el autor sale de la sesión", det.json.comments?.[0]?.author === det.json.ticket?.requester, det.json.comments?.[0]?.author);
} else if (!create) {
  console.log("(comentarios reales omitidos: usa --create)");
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
