import { Router } from "express";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { env } from "../config/env.js";
import { pool } from "../database/pg.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { limitsForOrganization } from "../services/planLimits.js";

const router = Router();

// Solo administradores, y siempre dentro de su propia organización (sale de la sesión, no del cuerpo).
router.use("/members", requireAuth, requireRole("admin"));

// La clave service_role solo se usa aquí para crear la cuenta de acceso del miembro. Es opcional para poder arrancar sin ella.
const admin = env.SUPABASE_SERVICE_ROLE_KEY
  ? createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;

const createSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(8).max(72),
  role: z.enum(["employee", "technician"]),
});

router.get("/members", async (req, res) => {
  const organizationId = req.auth!.organizationId;
  try {
    const [members, { plan, limits }] = await Promise.all([
      pool.query(
        `select u.id, u.full_name as "fullName", u.email, om.role
           from organization_members om
           join users u on u.id = om.user_id
          where om.organization_id = $1
          order by u.full_name`,
        [organizationId],
      ),
      limitsForOrganization(pool, organizationId),
    ]);
    res.json({ plan, limit: limits.users, members: members.rows });
  } catch (err) {
    console.error("Error en GET /members:", err);
    res.status(500).json({ error: "Error interno" });
  }
});

router.post("/members", async (req, res) => {
  if (!admin) {
    return res.status(503).json({ error: "La creación de miembros no está configurada en el servidor" });
  }
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Datos inválidos", details: parsed.error.issues });

  const { fullName, email, password, role } = parsed.data;
  const organizationId = req.auth!.organizationId;
  const client = await pool.connect();
  let authUserId: string | null = null;

  try {
    await client.query("begin");
    // Candado por organización: dos altas simultáneas no pueden pasarse del límite de usuarios.
    await client.query("select pg_advisory_xact_lock(hashtext($1))", [organizationId]);

    const { limits } = await limitsForOrganization(client, organizationId);
    const count = await client.query<{ n: number }>(
      `select count(*)::int as n from organization_members where organization_id = $1`,
      [organizationId],
    );
    if ((count.rows[0]?.n ?? 0) >= limits.users) {
      await client.query("rollback");
      return res.status(403).json({ error: `Tu plan permite hasta ${limits.users} usuarios` });
    }

    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (created.error || !created.data.user) {
      await client.query("rollback");
      const exists = created.error?.code === "email_exists" || /already|registered/i.test(created.error?.message ?? "");
      return res
        .status(exists ? 409 : 502)
        .json({ error: exists ? "Ese correo ya está registrado" : "No se pudo crear la cuenta" });
    }
    authUserId = created.data.user.id;

    const user = await client.query<{ id: string }>(
      `insert into users (auth_user_id, full_name, email) values ($1, $2, $3) returning id`,
      [authUserId, fullName, email],
    );
    await client.query(
      `insert into organization_members (organization_id, user_id, role) values ($1, $2, $3)`,
      [organizationId, user.rows[0]!.id, role],
    );

    await client.query("commit");
    res.status(201).json({ id: user.rows[0]!.id, fullName, email, role });
  } catch (err) {
    await client.query("rollback").catch(() => {});
    // Si la cuenta de acceso ya se creó pero la base falló, se deshace para no dejar cuentas huérfanas.
    if (authUserId) await admin.auth.admin.deleteUser(authUserId).catch(() => {});
    console.error("Error en POST /members:", err);
    res.status(500).json({ error: "No se pudo agregar al miembro" });
  } finally {
    client.release();
  }
});

/**
 * Cambia el rol de un miembro entre empleado y técnico. No se toca a los administradores.
 * Un técnico con tickets activos asignados no puede pasar a empleado: primero se reasignan.
 */
router.patch("/members/:userId", async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.userId);
  if (!id.success) return res.status(400).json({ error: "Id de usuario inválido" });
  const body = z.object({ role: z.enum(["employee", "technician"]) }).safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Datos inválidos", details: body.error.issues });

  const organizationId = req.auth!.organizationId;
  const client = await pool.connect();
  try {
    await client.query("begin");
    const found = await client.query<{ role: string }>(
      `select role from organization_members where organization_id = $1 and user_id = $2 for update`,
      [organizationId, id.data],
    );
    const current = found.rows[0];
    if (!current) {
      await client.query("rollback");
      return res.status(404).json({ error: "Miembro no encontrado" });
    }
    if (current.role === "admin") {
      await client.query("rollback");
      return res.status(403).json({ error: "No se puede cambiar el rol de un administrador" });
    }
    if (current.role === body.data.role) {
      await client.query("commit");
      return res.json({ id: id.data, role: current.role });
    }
    if (current.role === "technician") {
      const active = await client.query<{ n: number }>(
        `select count(*)::int as n from tickets
          where organization_id = $1 and assigned_to = $2 and status in ('open', 'in_progress', 'on_hold')`,
        [organizationId, id.data],
      );
      const n = active.rows[0]?.n ?? 0;
      if (n > 0) {
        await client.query("rollback");
        return res.status(409).json({ error: `Reasigna primero sus ${n} ticket(s) activos antes de cambiarle el rol` });
      }
    }
    await client.query(`update organization_members set role = $1 where organization_id = $2 and user_id = $3`, [
      body.data.role,
      organizationId,
      id.data,
    ]);
    await client.query("commit");
    res.json({ id: id.data, role: body.data.role });
  } catch (err) {
    await client.query("rollback").catch(() => {});
    console.error("Error en PATCH /members:", err);
    res.status(500).json({ error: "Error interno" });
  } finally {
    client.release();
  }
});

/** Quita al miembro de la organización (no borra su cuenta ni su historial). No se puede quitar a un administrador. */
router.delete("/members/:userId", async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.userId);
  if (!id.success) return res.status(400).json({ error: "Id de usuario inválido" });

  try {
    const { rowCount } = await pool.query(
      `delete from organization_members
        where organization_id = $1 and user_id = $2 and role <> 'admin'`,
      [req.auth!.organizationId, id.data],
    );
    if (!rowCount) return res.status(404).json({ error: "Miembro no encontrado (los administradores no se pueden quitar)" });
    res.status(204).end();
  } catch (err) {
    console.error("Error en DELETE /members:", err);
    res.status(500).json({ error: "Error interno" });
  }
});

export default router;
