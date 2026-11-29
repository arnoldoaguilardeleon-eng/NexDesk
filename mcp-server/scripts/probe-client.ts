import { randomUUID } from "node:crypto";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { SignJWT, decodeJwt } from "jose";
import { env } from "../src/config/env.js";

/**
 * Prueba mínima SIN IA: un cliente MCP descubre e invoca herramientas, y se comprueba que
 * los tokens inválidos se rechazan. Uso: tsx --env-file=.env scripts/probe-client.ts <token interno>
 */
const url = `http://127.0.0.1:${env.PORT}/mcp`;
const goodToken = process.argv[2];
if (!goodToken) {
  console.error("Uso: tsx --env-file=.env scripts/probe-client.ts <token interno>");
  process.exit(1);
}

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  console.log(`${ok ? "OK    " : "FALLA "} ${label}${detail ? ": " + detail : ""}`);
  if (!ok) failures++;
}

async function sign(secret: string, audience: string) {
  return new SignJWT({ org_id: randomUUID() })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(randomUUID())
    .setIssuer("nexdesk-backend")
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime("60s")
    .sign(new TextEncoder().encode(secret));
}

async function statusOf(token?: string) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  });
  return res.status;
}

// 1. Flujo válido con el cliente MCP del SDK
const client = new Client({ name: "nexdesk-probe", version: "0.1.0" });
await client.connect(new StreamableHTTPClientTransport(new URL(url), { authProvider: { token: async () => goodToken } }));
const tools = (await client.listTools()).tools.map((t) => t.name);
check("tools/list descubre las herramientas", tools.includes("get_my_account"), tools.join(", "));
check("el servidor publica instrucciones para el modelo", Boolean(client.getInstructions()));
const res = await client.callTool({ name: "get_my_account", arguments: {} });
const first = res.content[0];
const body = first && first.type === "text" ? JSON.parse(first.text) : {};
check("tools/call get_my_account responde sin error", res.isError !== true, body.role ?? "");
check("la identidad sale del token (user.id coincide con sub)", body.user?.id === decodeJwt(goodToken).sub);
await client.close();

// 2. Rechazos
check("sin token -> 401", (await statusOf()) === 401);
check("token alterado -> 401", (await statusOf(goodToken + "x")) === 401);
check("firmado con otro secreto -> 401", (await statusOf(await sign("x".repeat(40), "mcp-server"))) === 401);
check("audiencia incorrecta -> 401", (await statusOf(await sign(env.MCP_INTERNAL_JWT_SECRET, "otro-servicio"))) === 401);
const get = await fetch(url, { method: "GET" });
check("GET /mcp -> 405 (modo sin estado)", get.status === 405);

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS PASARON" : `\n${failures} PRUEBA(S) FALLARON`);
process.exit(failures === 0 ? 0 : 1);
