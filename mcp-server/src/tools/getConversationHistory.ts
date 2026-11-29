import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { callBackend } from "../backend/client.js";
import type { InternalIdentity } from "../server/auth.js";
import { UNTRUSTED_NOTE, fail, ok } from "./shared.js";

const inputSchema = z.object({
  conversationId: z
    .string()
    .regex(/^[a-f0-9]{24}$/i, "Debe ser un id de conversación de 24 caracteres hexadecimales")
    .optional()
    .describe("Id de una conversación. Si se omite, se listan las conversaciones recientes."),
  limit: z.number().int().min(1).max(100).optional().describe("Máximo de elementos a devolver (1 a 100)."),
});

interface ConversationItem {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

interface MessageItem {
  id: string;
  role: string;
  content: string;
  ticketId: string | null;
  createdAt: string;
}

export function registerGetConversationHistory(server: McpServer, identity: InternalIdentity) {
  server.registerTool(
    "get_conversation_history",
    {
      title: "Historial de conversaciones",
      description:
        "Consulta el historial de chat del usuario actual. Sin conversationId lista sus conversaciones recientes (id, título y fechas); con conversationId devuelve los mensajes de esa conversación en orden cronológico. Solo accede a conversaciones propias: una ajena o inexistente devuelve 'Conversación no encontrada'.",
      inputSchema,
    },
    async ({ conversationId, limit }) => {
      try {
        if (!conversationId) {
          const items = await callBackend<ConversationItem[]>(identity, "GET", "/internal/conversations", {
            query: { limit },
          });
          return ok({ count: items.length, conversations: items, nota: UNTRUSTED_NOTE });
        }
        const messages = await callBackend<MessageItem[]>(
          identity,
          "GET",
          `/internal/conversations/${encodeURIComponent(conversationId)}/messages`,
          { query: { limit } },
        );
        return ok({ conversationId, count: messages.length, messages, nota: UNTRUSTED_NOTE });
      } catch (err) {
        return fail(err);
      }
    },
  );
}
