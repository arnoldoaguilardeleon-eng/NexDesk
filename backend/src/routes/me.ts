import { Router } from "express";
import { z } from "zod";
import { pool } from "../database/pg.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();

// Cualquier usuario autenticado: su perfil, organización y rol.
router.get("/me", requireAuth, (req, res) => {
  res.json(req.auth);
});

// El usuario solo puede cambiar su propio nombre; el id sale de la sesión, nunca del cuerpo.
router.patch("/me", requireAuth, async (req, res) => {
  const parsed = z.object({ fullName: z.string().trim().min(2).max(100) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Datos inválidos", details: parsed.error.issues });
  try {
    await pool.query(`update users set full_name = $1 where id = $2`, [parsed.data.fullName, req.auth!.userId]);
    res.json({ ...req.auth, fullName: parsed.data.fullName });
  } catch (err) {
    console.error("Error en PATCH /me:", err);
    res.status(500).json({ error: "Error interno" });
  }
});

// Solo administradores: demuestra el control de roles en el backend.
router.get("/admin-only", requireAuth, requireRole("admin"), (req, res) => {
  res.json({ ok: true, message: `Hola ${req.auth!.fullName}, tienes acceso de administrador` });
});

export default router;
