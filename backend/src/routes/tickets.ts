import { Router } from "express";
import type { Response } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import {
  MAX_COMMENT_LENGTH,
  PRIORITIES,
  STATUSES,
  ServiceError,
  addTicketComment,
  assignTicket,
  createTicket,
  getTicketDetails,
  listTickets,
  updateTicketStatus,
} from "../services/tickets.js";

const router = Router();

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

function handleError(err: unknown, res: Response) {
  if (err instanceof ServiceError) return res.status(err.status).json({ error: err.message });
  console.error("Error en tickets:", err);
  return res.status(500).json({ error: "Error interno" });
}

router.post("/tickets", requireAuth, async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Datos inválidos", details: parsed.error.issues });
  }
  try {
    const ticket = await createTicket(req.auth!, parsed.data);
    res.status(201).json(ticket);
  } catch (err) {
    handleError(err, res);
  }
});

router.get("/tickets", requireAuth, async (req, res) => {
  const parsed = listSchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ error: "Parámetros inválidos", details: parsed.error.issues });
  }
  try {
    const tickets = await listTickets(req.auth!, parsed.data);
    res.json(tickets);
  } catch (err) {
    handleError(err, res);
  }
});

router.get("/tickets/:id", requireAuth, async (req, res) => {
  const parsed = z.string().uuid().safeParse(req.params.id);
  if (!parsed.success) return res.status(400).json({ error: "Id de ticket inválido" });
  try {
    res.json(await getTicketDetails(req.auth!, parsed.data));
  } catch (err) {
    handleError(err, res);
  }
});

const idSchema = z.string().uuid();

router.patch("/tickets/:id/status", requireAuth, async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) return res.status(400).json({ error: "Id de ticket inválido" });
  const body = z.object({ status: z.enum(STATUSES) }).safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Datos inválidos", details: body.error.issues });
  try {
    res.json(await updateTicketStatus(req.auth!, id.data, body.data.status));
  } catch (err) {
    handleError(err, res);
  }
});

router.put("/tickets/:id/assignee", requireAuth, async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) return res.status(400).json({ error: "Id de ticket inválido" });
  const body = z.object({ assigneeId: z.string().uuid().nullable() }).safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Datos inválidos", details: body.error.issues });
  try {
    res.json(await assignTicket(req.auth!, id.data, body.data.assigneeId));
  } catch (err) {
    handleError(err, res);
  }
});

router.post("/tickets/:id/comments", requireAuth, async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) return res.status(400).json({ error: "Id de ticket inválido" });
  const body = z.object({ body: z.string().trim().min(1).max(MAX_COMMENT_LENGTH) }).safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Datos inválidos", details: body.error.issues });
  try {
    res.status(201).json(await addTicketComment(req.auth!, id.data, body.data.body));
  } catch (err) {
    handleError(err, res);
  }
});

export default router;
