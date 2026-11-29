import type { NextFunction, Request, Response } from "express";
import { pool } from "../database/pg.js";
import { verifyInternalToken } from "../internal/token.js";

/**
 * Autenticación de los endpoints internos (los que llama el servidor MCP).
 * 1) Verifica el token interno firmado.
 * 2) Vuelve a consultar el rol en organization_members: el rol nunca viaja en el token.
 */
export async function requireInternalToken(req: Request, res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    if (!token) return res.status(401).json({ error: "Falta el token interno" });

    let identity;
    try {
      identity = await verifyInternalToken(token);
    } catch {
      return res.status(401).json({ error: "Token interno inválido o expirado" });
    }

    const { rows } = await pool.query(
      `select u.id as user_id, u.auth_user_id, u.full_name, u.email, om.organization_id, om.role
         from users u
         join organization_members om on om.user_id = u.id
        where u.id = $1 and om.organization_id = $2`,
      [identity.userId, identity.organizationId],
    );
    if (rows.length === 0) {
      return res.status(403).json({ error: "El usuario ya no pertenece a esa organización" });
    }

    const r = rows[0];
    req.auth = {
      userId: r.user_id,
      authUserId: r.auth_user_id,
      email: r.email,
      fullName: r.full_name,
      organizationId: r.organization_id,
      role: r.role,
    };
    next();
  } catch (err) {
    console.error("Error en requireInternalToken:", err);
    res.status(500).json({ error: "Error interno de autenticación" });
  }
}
