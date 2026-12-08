import { Router } from "express";
import type { Response } from "express";
import { z } from "zod";
import { requireInternalToken } from "../middleware/internalAuth.js";
import { getMyAccount } from "../services/account.js";
import { getStats } from "../services/stats.js";
import { getMessages, listConversations } from "../services/conversations.js";
import {
  MAX_COMMENT_LENGTH,
  PRIORITIES,
  STATUSES,
  ServiceError,
  addTicketComment,
  assignTicket,
  createTicket,
  getTicketDetails,
  listTechnicians,
  listTickets,
  updateTicketStatus,
} from "../services/tickets.js";

/**
 * Endpoints internos: solo los llama el servidor MCP, con el token interno firmado.
 * La identidad sale del token; cualquier campo de identidad en el cuerpo se descarta.
 */
const router = Router();
router.use(requireInternalToken);

const createSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(5000),
  category: z.string().trim().min(1).max(50).optional(),
  priority: z.enum(PRIORITIES).optional(),
});

const listSchema = z.object({
  status: z.enum(STATUSES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const conversationsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const messagesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

const ticketIdSchema = z.string().uuid();

const commentSchema = z.object({
  body: z.string().trim().min(1).max(MAX_COMMENT_LENGTH),
});

function handleError(err: unknown, res: Response) {
  if (err instanceof ServiceError) return res.status(err.status).json({ error: err.message });
  console.error("Error en endpoint interno:", err);
  return res.status(500).json({ error: "Error interno" });
}

router.get("/account", async (req, res) => {
  try {
    res.json(await getMyAccount(req.auth!));
  } catch (err) {
    handleError(err, res);
  }
});

router.get("/stats", async (req, res) => {
  try {
    res.json(await getStats(req.auth!));
  } catch (err) {
    handleError(err, res);
  }
});

router.post("/tickets", async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Datos inválidos", details: parsed.error.issues });
  }
  try {
    res.status(201).json(await createTicket(req.auth!, parsed.data, "mcp"));
  } catch (err) {
    handleError(err, res);
  }
});

router.get("/tickets", async (req, res) => {
  const parsed = listSchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ error: "Parámetros inválidos", details: parsed.error.issues });
  }
  try {
    res.json(await listTickets(req.auth!, parsed.data));
  } catch (err) {
    handleError(err, res);
  }
});

/** Detalle de un ticket visible para el usuario del token (con comentarios). 404 si no existe o no es visible. */
router.get("/tickets/:id", async (req, res) => {
  const id = ticketIdSchema.safeParse(req.params.id);
  if (!id.success) return res.status(400).json({ error: "Id de ticket inválido" });
  try {
    res.json(await getTicketDetails(req.auth!, id.data));
  } catch (err) {
    handleError(err, res);
  }
});

/** Agrega un comentario a un ticket visible para el usuario del token. El autor sale del token, no del cuerpo. */
router.post("/tickets/:id/comments", async (req, res) => {
  const id = ticketIdSchema.safeParse(req.params.id);
  if (!id.success) return res.status(400).json({ error: "Id de ticket inválido" });
  const parsed = commentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Datos inválidos", details: parsed.error.issues });
  }
  try {
    res.status(201).json(await addTicketComment(req.auth!, id.data, parsed.data.body));
  } catch (err) {
    handleError(err, res);
  }
});

/** Cambia el estado de un ticket. Permisos y visibilidad los decide el servicio (admin: todos; técnico: asignados). */
router.post("/tickets/:id/status", async (req, res) => {
  const id = ticketIdSchema.safeParse(req.params.id);
  if (!id.success) return res.status(400).json({ error: "Id de ticket inválido" });
  const body = z.object({ status: z.enum(STATUSES) }).safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Datos inválidos", details: body.error.issues });
  try {
    res.json(await updateTicketStatus(req.auth!, id.data, body.data.status, "mcp"));
  } catch (err) {
    handleError(err, res);
  }
});

/** Asigna o quita el técnico de un ticket. Solo administradores (lo valida el servicio). */
router.post("/tickets/:id/assign", async (req, res) => {
  const id = ticketIdSchema.safeParse(req.params.id);
  if (!id.success) return res.status(400).json({ error: "Id de ticket inválido" });
  const body = z.object({ assigneeId: z.string().uuid().nullable() }).safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Datos inválidos", details: body.error.issues });
  try {
    res.json(await assignTicket(req.auth!, id.data, body.data.assigneeId, "mcp"));
  } catch (err) {
    handleError(err, res);
  }
});

router.get("/technicians", async (req, res) => {
  try {
    res.json(await listTechnicians(req.auth!));
  } catch (err) {
    handleError(err, res);
  }
});

/** Conversaciones recientes del usuario del token (MongoDB). Nunca devuelve las de otros usuarios. */
router.get("/conversations", async (req, res) => {
  const parsed = conversationsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ error: "Parámetros inválidos", details: parsed.error.issues });
  }
  try {
    const rows = await listConversations(req.auth!, parsed.data.limit);
    res.json(
      rows.map((c) => ({
        id: String(c._id),
        title: c.title,
        createdAt: c.created_at,
        updatedAt: c.updated_at,
      })),
    );
  } catch (err) {
    handleError(err, res);
  }
});

/** Mensajes de una conversación propia, en orden cronológico. 404 si no existe o es ajena. */
router.get("/conversations/:id/messages", async (req, res) => {
  const parsed = messagesQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ error: "Parámetros inválidos", details: parsed.error.issues });
  }
  try {
    const rows = await getMessages(req.auth!, req.params.id, parsed.data.limit);
    res.json(
      rows.map((m) => ({
        id: String(m._id),
        role: m.role,
        content: m.content,
        ticketId: (m as unknown as { ticket_id?: string }).ticket_id ?? null,
        createdAt: m.created_at,
      })),
    );
  } catch (err) {
    handleError(err, res);
  }
});

export default router;
