import type { NextFunction, Request, Response } from "express";

/**
 * Límite de peticiones en memoria (ventana fija). Suficiente para una sola instancia en Render;
 * con varias instancias habría que moverlo a Redis o a la base de datos.
 */
export function rateLimit(opts: { windowMs: number; max: number; key: (req: Request) => string; message: string }) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  // Limpieza periódica para que el mapa no crezca sin fin.
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
  }, opts.windowMs).unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const k = opts.key(req);
    const entry = hits.get(k);

    if (!entry || entry.resetAt <= now) {
      hits.set(k, { count: 1, resetAt: now + opts.windowMs });
      return next();
    }
    if (entry.count >= opts.max) {
      const retry = Math.ceil((entry.resetAt - now) / 1000);
      res.setHeader("Retry-After", String(retry));
      return res.status(429).json({ error: `${opts.message} Intenta de nuevo en ${retry} s.` });
    }
    entry.count++;
    next();
  };
}
