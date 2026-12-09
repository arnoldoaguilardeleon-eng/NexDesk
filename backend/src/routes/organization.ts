import { Router } from "express";
import { z } from "zod";
import { pool } from "../database/pg.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { limitsForOrganization } from "../services/planLimits.js";

const router = Router();

async function loadOrganization(organizationId: string) {
  const [org, { plan }] = await Promise.all([
    pool.query<{ id: string; name: string }>(`select id, name from organizations where id = $1`, [organizationId]),
    limitsForOrganization(pool, organizationId),
  ]);
  return { id: org.rows[0]?.id ?? organizationId, name: org.rows[0]?.name ?? "", plan };
}

// Cualquier miembro puede ver los datos de su organización (nunca la de otra: sale de la sesión).
router.get("/organization", requireAuth, async (req, res) => {
  try {
    res.json(await loadOrganization(req.auth!.organizationId));
  } catch (err) {
    console.error("Error en GET /organization:", err);
    res.status(500).json({ error: "Error interno" });
  }
});

// Solo administradores pueden renombrarla.
router.patch("/organization", requireAuth, requireRole("admin"), async (req, res) => {
  const parsed = z.object({ name: z.string().trim().min(2).max(100) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Datos inválidos", details: parsed.error.issues });
  try {
    await pool.query(`update organizations set name = $1 where id = $2`, [parsed.data.name, req.auth!.organizationId]);
    res.json(await loadOrganization(req.auth!.organizationId));
  } catch (err) {
    console.error("Error en PATCH /organization:", err);
    res.status(500).json({ error: "Error interno" });
  }
});

export default router;
