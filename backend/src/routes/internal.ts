import { Router } from "express";
import type { Response } from "express";
import { z } from "zod";
import { requireInternalToken } from "../middleware/internalAuth.js";
import { getMyAccount } from "../services/account.js";
import { PRIORITIES, STATUSES, ServiceError, createTicket, listTickets } from "../services/tickets.js";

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

router.post("/tickets", async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Datos inválidos", details: parsed.error.issues });
  }
  try {
    res.status(201).json(await createTicket(req.auth!, parsed.data));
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

export default router;
