import { Router } from "express";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { env } from "../config/env.js";
import { pool } from "../database/pg.js";

const router = Router();

const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const schema = z.object({
  fullName: z.string().trim().min(2).max(100),
  organizationName: z.string().trim().min(2).max(100),
});

/**
 * Alta de una organización nueva. Exige una sesión válida de Supabase (con correo confirmado si el
 * proyecto lo pide) y crea, en una sola transacción: organización, usuario, membresía admin y suscripción Free.
 * Si el usuario ya existe responde 409. El rol siempre es admin de SU organización; nunca llega del cliente.
 */
router.post("/register", async (req, res) => {
  const header = req.headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Falta el token de autenticación" });

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user?.email) return res.status(401).json({ error: "Token inválido o expirado" });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Datos inválidos", details: parsed.error.issues });

  const client = await pool.connect();
  try {
    await client.query("begin");

    const org = await client.query<{ id: string }>(
      `insert into organizations (name) values ($1) returning id`,
      [parsed.data.organizationName],
    );
    const user = await client.query<{ id: string }>(
      `insert into users (auth_user_id, full_name, email) values ($1, $2, $3) returning id`,
      [data.user.id, parsed.data.fullName, data.user.email],
    );
    await client.query(
      `insert into organization_members (organization_id, user_id, role) values ($1, $2, 'admin')`,
      [org.rows[0]!.id, user.rows[0]!.id],
    );
    await client.query(
      `insert into subscriptions (organization_id, plan, status) values ($1, 'free', 'active')`,
      [org.rows[0]!.id],
    );

    await client.query("commit");
    res.status(201).json({ organizationId: org.rows[0]!.id });
  } catch (err) {
    await client.query("rollback").catch(() => {});
    if ((err as { code?: string }).code === "23505") {
      return res.status(409).json({ error: "Esta cuenta ya tiene una organización" });
    }
    console.error("Error en /register:", err);
    res.status(500).json({ error: "No se pudo crear la organización" });
  } finally {
    client.release();
  }
});

export default router;
