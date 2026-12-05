import { createMcpExpressApp } from "@modelcontextprotocol/express";
import { NodeStreamableHTTPServerTransport } from "@modelcontextprotocol/node";
import { env } from "./config/env.js";
import { requireInternalToken } from "./server/auth.js";
import { createServer } from "./server/createServer.js";

const app = createMcpExpressApp({ host: "0.0.0.0" });

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.post("/mcp", requireInternalToken, async (req, res) => {
  const server = createServer(req.internal!);
  const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => {
    void transport.close();
    void server.close();
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error("Error en /mcp:", err);
    if (!res.headersSent) res.status(500).json({ error: "Error interno del servidor MCP" });
  }
});

// Modo sin estado: no hay sesiones ni flujo GET/DELETE.
app.all("/mcp", (_req, res) => {
  res.status(405).json({ error: "Método no permitido" });
});

app.listen(env.PORT, "0.0.0.0", () => {
  console.log(`Servidor MCP escuchando en el puerto ${env.PORT} (/mcp)`);
});
