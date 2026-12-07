import type { NextFunction, Request, Response } from "express";
import { jwtVerify } from "jose";
import { z } from "zod";
import { env } from "../config/env.js";

/** El servidor MCP solo VERIFICA el token interno; nunca lo firma. */
const key = new TextEncoder().encode(env.MCP_INTERNAL_JWT_SECRET);
const AUDIENCE = "mcp-server";
const ISSUER = "nexdesk-backend";

const claimsSchema = z.object({
  sub: z.string().uuid(),
  org_id: z.string().uuid(),
});

export interface InternalIdentity {
  userId: string;
  organizationId: string;
  /** Token original, para reenviarlo al backend en cada llamada de herramienta. */
  token: string;
}

declare global {
  namespace Express {
    interface Request {
      internal?: InternalIdentity;
    }
  }
}

export async function verifyInternalToken(token: string): Promise<InternalIdentity> {
  const { payload } = await jwtVerify(token, key, {
    algorithms: ["HS256"],
    issuer: ISSUER,
    audience: AUDIENCE,
    requiredClaims: ["exp", "iat", "sub"],
    maxTokenAge: "90s",
    clockTolerance: 5,
  });
  const claims = claimsSchema.parse(payload);
  return { userId: claims.sub, organizationId: claims.org_id, token };
}

/** Rechaza con 401 cualquier petición sin token interno válido, antes de llegar al protocolo MCP. */
export async function requireInternalToken(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Falta el token interno" });
  try {
    req.internal = await verifyInternalToken(token);
  } catch (err) {
    console.error(
      "[MCP AUTH] Token rechazado:",
      err instanceof Error ? `${err.name}: ${err.message}` : "Error desconocido"
    );
    return res.status(401).json({ error: "Token interno inválido o expirado" });
  }
  next();
}
