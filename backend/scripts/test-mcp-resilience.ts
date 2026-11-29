import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { env } from "../src/config/env.js";
import { pool } from "../src/database/pg.js";
import { signInternalToken } from "../src/internal/token.js";
import { withMcpClient } from "../src/mcp/client.js";

/**
 * Pruebas de resiliencia del cliente MCP, SIN IA. Una sola a la vez:
 *   npm run test:mcp:resilience -- --backend-down   (apaga ANTES el backend; deja encendido el servidor MCP)
 *   npm run test:mcp:resilience -- --expiry         (backend y servidor MCP encendidos; tarda ~70 s)
 */
const MODE = process.argv.includes("--backend-down") ? "backend-down" : process.argv.includes("--expiry") ? "expiry" : null;
if (!MODE) {
  console.error("Uso: npm run test:mcp:resilience -- --backend-down | --expiry");
  process.exit(1);
}

const EMPLOYEE_EMAIL = "empleado@test.com";
const WAIT_MS = 65_000; // el token interno dura 60 s

let failures = 0;
function check(label: string, passed: boolean, detail = "") {
  console.log(`${passed ? "OK    " : "FALLA "} ${label}${detail ? ": " + detail : ""}`);
  if (!passed) failures++;
}

async function employeeIdentity() {
  const { rows } = await pool.query(
    `select u.id as user_id, om.organization_id
       from users u join organization_members om on om.user_id = u.id
      where u.email = $1 order by om.organization_id limit 1`,
    [EMPLOYEE_EMAIL],
  );
  if (rows.length === 0) throw new Error(`Usuario de prueba no encontrado: ${EMPLOYEE_EMAIL}`);
  return { userId: rows[0].user_id as string, organizationId: rows[0].organization_id as string };
}

async function backendIsUp(): Promise<boolean> {
  try {
    await fetch(`http://127.0.0.1:${env.PORT}/health`, { signal: AbortSignal.timeout(3000) });
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const identity = await employeeIdentity();

  if (MODE === "backend-down") {
    console.log("== Backend apagado ==");
    if (await backendIsUp()) {
      console.error(`El backend SIGUE encendido en el puerto ${env.PORT}. Apágalo (Ctrl + C en su terminal) y repite.`);
      failures++;
      return;
    }
    check("precondición: el backend no responde", true);
    const text = await withMcpClient(identity, async (client) => {
      const res = await client.callTool({ name: "get_my_account", arguments: {} });
      const first = res.content[0];
      return { isError: res.isError === true, text: first && first.type === "text" ? first.text : "" };
    });
    check("la herramienta devuelve error (no se cuelga ni lanza excepción)", text.isError, text.text);
    check("el mensaje es claro para el modelo", text.text.includes("no está disponible"));
    check(
      "el mensaje no filtra detalles internos",
      !/ECONNREFUSED|127\.0\.0\.1|localhost|fetch failed|:3000/i.test(text.text),
    );
  }

  if (MODE === "expiry") {
    console.log("== Token vencido durante una sesión ==");
    // Control: un cliente con UN token fijo, firmado ahora. Demuestra que la espera sí vence tokens.
    const stale = await signInternalToken(identity);
    const staleClient = new Client({ name: "nexdesk-stale-control", version: "1.0.0" });
    await staleClient.connect(
      new StreamableHTTPClientTransport(new URL("/mcp", env.MCP_SERVER_URL), {
        authProvider: { token: async () => stale },
      }),
    );

    await withMcpClient(identity, async (client) => {
      const before = await client.callTool({ name: "get_my_account", arguments: {} });
      check("llamada inicial funciona", before.isError !== true);
      console.log(`Esperando ${WAIT_MS / 1000} s con la sesión abierta (el token interno dura 60 s)...`);
      await new Promise((r) => setTimeout(r, WAIT_MS));
      const after = await client.callTool({ name: "get_my_account", arguments: {} });
      check("cliente del backend: la llamada tras vencer el primer token funciona", after.isError !== true);
    });

    let staleFailed = false;
    let detail = "";
    try {
      const res = await staleClient.callTool({ name: "get_my_account", arguments: {} });
      staleFailed = res.isError === true;
      detail = "respondió con error de herramienta";
    } catch (err) {
      staleFailed = true;
      detail = err instanceof Error ? err.constructor.name : "excepción";
    }
    check("control: con un token fijo la misma llamada FALLA", staleFailed, detail);
    await staleClient.close().catch(() => {});
  }

  console.log(failures === 0 ? "\nTODAS LAS PRUEBAS PASARON" : `\n${failures} PRUEBA(S) FALLARON`);
}

main()
  .catch((err) => {
    console.error("ERROR:", err instanceof Error ? err.message : err);
    failures++;
  })
  .finally(async () => {
    await pool.end();
    process.exitCode = failures === 0 ? 0 : 1;
  });