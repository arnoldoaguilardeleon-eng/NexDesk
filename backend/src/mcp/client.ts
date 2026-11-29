import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { env } from "../config/env.js";
import { signInternalToken } from "../internal/token.js";
import type { AuthContext } from "../types/auth.js";

/** Solo se necesita la identidad: el rol nunca viaja en el token interno. */
type McpIdentity = Pick<AuthContext, "userId" | "organizationId">;

/**
 * Abre un cliente MCP para UN usuario, ejecuta `fn` y lo cierra siempre.
 *
 * - Un cliente por usuario y por petición: el token lleva la identidad, así que
 *   compartir un cliente entre usuarios mezclaría identidades.
 * - `authProvider.token()` se llama antes de CADA petición HTTP, y aquí firma un
 *   token nuevo cada vez: nunca se envía uno vencido (TTL de 60 s).
 */
export async function withMcpClient<T>(identity: McpIdentity, fn: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ name: "nexdesk-backend", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL("/mcp", env.MCP_SERVER_URL), {
    authProvider: {
      token: () =>
        signInternalToken({ userId: identity.userId, organizationId: identity.organizationId }),
    },
  });
  try {
    await client.connect(transport);
    return await fn(client);
  } finally {
    await client.close().catch(() => {});
  }
}