import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import {
  createConversation,
  deleteConversation,
  getMessages,
  listConversations,
} from "../services/conversations.js";
import { ServiceError } from "../services/tickets.js";
import { runChatTurn } from "../ai/chatService.js";
import { createAiProvider } from "../ai/gemini.js";
import { AiProviderError } from "../ai/types.js";
import { consumeChatMessage, refundChatMessage } from "../services/planLimits.js";
import { rateLimit } from "../middleware/rateLimit.js";

const messageLimiter = rateLimit({
  windowMs: 60_000,
  max: 10,
  key: (req) => req.auth?.userId ?? req.ip ?? "?",
  message: "Estás enviando mensajes muy rápido.",
});

const router = Router();

const createSchema = z.object({
  title: z.string().trim().min(1).max(100).optional(),
});

const messageSchema = z.object({
  message: z.string().trim().min(1).max(10_000),
});

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

function handleError(error: unknown, res: import("express").Response) {
  if (error instanceof ServiceError) {
    return res.status(error.status).json({ error: error.message });
  }

  if (error instanceof AiProviderError) {
    const status = error.kind === "rate_limit" ? 429
      : error.kind === "auth" ? 503
      : error.kind === "unavailable" ? 503
      : 502;

    return res.status(status).json({ error: error.message, code: error.kind });
  }

  console.error("Error en chat:", error);
  return res.status(500).json({ error: "Error interno del chat" });
}

router.use(requireAuth);

router.get("/conversations", async (req, res) => {
  try {
    const rows = await listConversations(req.auth!);
    res.json(rows.map((row) => ({
      id: String(row._id),
      title: row.title,
      created_at: row.created_at,
      updated_at: row.updated_at,
    })));
  } catch (error) {
    handleError(error, res);
  }
});

router.post("/conversations", async (req, res) => {
  const parsed = createSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: "Datos inválidos", details: parsed.error.issues });
  }

  try {
    const conversation = await createConversation(
      req.auth!,
      parsed.data.title ?? "Nueva conversación",
    );

    res.status(201).json({
      id: String(conversation._id),
      title: conversation.title,
      created_at: conversation.created_at,
      updated_at: conversation.updated_at,
    });
  } catch (error) {
    handleError(error, res);
  }
});

router.get("/conversations/:id/messages", async (req, res) => {
  const id = z.string().regex(/^[a-f0-9]{24}$/i).safeParse(req.params.id);
  const query = querySchema.safeParse(req.query);

  if (!id.success) return res.status(400).json({ error: "Id de conversación inválido" });
  if (!query.success) return res.status(400).json({ error: "Parámetros inválidos" });

  try {
    const rows = await getMessages(req.auth!, id.data, query.data.limit);

    res.json(rows.map((row) => ({
      id: String(row._id),
      role: row.role,
      content: row.content,
      tool_calls: row.tool_calls,
      tool_name: row.tool_name,
      tool_status: row.tool_status,
      created_at: row.created_at,
    })));
  } catch (error) {
    handleError(error, res);
  }
});

router.post("/conversations/:id/messages", messageLimiter, async (req, res) => {
  const id = z.string().regex(/^[a-f0-9]{24}$/i).safeParse(req.params.id);
  const parsed = messageSchema.safeParse(req.body);

  if (!id.success) return res.status(400).json({ error: "Id de conversación inválido" });
  if (!parsed.success) {
    return res.status(400).json({ error: "Mensaje inválido", details: parsed.error.issues });
  }

  let reserved = false;
  try {
    const quota = await consumeChatMessage(req.auth!);
    if (!quota.allowed) {
      return res.status(429).json({
        error: `Alcanzaste el límite de ${quota.limit} mensajes diarios de tu plan. Inténtalo mañana.`,
        code: "daily_limit",
      });
    }
    reserved = true;

    const provider = createAiProvider();
    const result = await runChatTurn({
      auth: req.auth!,
      conversationId: id.data,
      message: parsed.data.message,
      provider,
    });

    if (result.failed) await refundChatMessage(req.auth!).catch(() => {});
    res.status(result.failed ? 502 : 200).json(result);
  } catch (error) {
    if (reserved) await refundChatMessage(req.auth!).catch(() => {});
    handleError(error, res);
  }
});

router.delete("/conversations/:id", async (req, res) => {
  const id = z.string().regex(/^[a-f0-9]{24}$/i).safeParse(req.params.id);
  if (!id.success) return res.status(400).json({ error: "Id de conversación inválido" });

  try {
    await deleteConversation(req.auth!, id.data);
    res.status(204).end();
  } catch (error) {
    handleError(error, res);
  }
});

export default router;
