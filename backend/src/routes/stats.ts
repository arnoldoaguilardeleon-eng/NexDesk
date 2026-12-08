import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { getStats } from "../services/stats.js";

const router = Router();

router.get("/stats", requireAuth, async (req, res) => {
  try {
    res.json(await getStats(req.auth!));
  } catch (err) {
    console.error("Error en /stats:", err);
    res.status(500).json({ error: "Error interno" });
  }
});

export default router;
