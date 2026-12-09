import type { PoolClient } from "pg";
import { pool } from "../database/pg.js";
import type { AuthContext, Role } from "../types/auth.js";
import { limitsForOrganization } from "./planLimits.js";
import { computeSla } from "./sla.js";

export const PRIORITIES = ["low", "medium", "high", "critical"] as const;
export const STATUSES = ["open", "in_progress", "on_hold", "resolved", "closed"] as const;

export type Priority = (typeof PRIORITIES)[number];
export type Status = (typeof STATUSES)[number];
export type EventSource = "api" | "mcp";

export interface CreateTicketInput {
  title: string;
  description: string;
  category?: string;
  priority?: Priority;
}

export interface ListTicketsFilters {
  status?: Status;
  priority?: Priority;
  limit: number;
}

/** Error con código HTTP para que las rutas respondan sin adivinar. */
export class ServiceError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const COLUMNS = `id, number, organization_id, reported_by, assigned_to,
                 title, description, category, priority, status, created_at, updated_at, resolved_at`;

/** Historial de solo anexar. Se escribe en la misma transacción que el cambio que describe. */
async function insertEvent(
  client: PoolClient,
  auth: AuthContext,
  ticketId: string,
  source: EventSource,
  type: "created" | "status_changed" | "assigned" | "unassigned",
  fromValue: string | null,
  toValue: string | null,
) {
  await client.query(
    `insert into ticket_events (ticket_id, organization_id, actor_id, actor_role, source, type, from_value, to_value)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [ticketId, auth.organizationId, auth.userId, auth.role, source, type, fromValue, toValue],
  );
}

/** Solo el empleado crea tickets. El usuario y la organización salen de la sesión, nunca del cuerpo. */
export async function createTicket(auth: AuthContext, input: CreateTicketInput, source: EventSource = "api") {
  if (auth.role !== "employee") {
    throw new ServiceError(403, "Solo los empleados pueden crear tickets");
  }

  // Transacción + candado por organización: dos creaciones simultáneas no pueden pasarse del tope mensual.
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("select pg_advisory_xact_lock(hashtext($1))", [auth.organizationId]);

    const { limits } = await limitsForOrganization(client, auth.organizationId);
    const used = await client.query<{ n: number }>(
      `select count(*)::int as n from tickets
        where organization_id = $1 and created_at >= date_trunc('month', now())`,
      [auth.organizationId],
    );
    if ((used.rows[0]?.n ?? 0) >= limits.ticketsPerMonth) {
      throw new ServiceError(
        403,
        `Tu organización alcanzó el límite de ${limits.ticketsPerMonth} tickets al mes de su plan`,
      );
    }

    const { rows } = await client.query(
      `insert into tickets (organization_id, reported_by, title, description, category, priority)
       values ($1, $2, $3, $4, coalesce($5, 'general'), coalesce($6, 'medium'))
       returning ${COLUMNS}`,
      [
        auth.organizationId,
        auth.userId,
        input.title,
        input.description,
        input.category ?? null,
        input.priority ?? null,
      ],
    );
    await insertEvent(client, auth, rows[0].id, source, "created", null, null);
    await client.query("commit");
    return rows[0];
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/** Condiciones de visibilidad comunes: organización + regla del rol. Se usa en listar y en detalle. */
export function visibility(auth: AuthContext, params: unknown[]): string[] {
  params.push(auth.organizationId);
  const where = [`organization_id = $${params.length}`];

  if (auth.role === "employee") {
    params.push(auth.userId);
    where.push(`reported_by = $${params.length}`);
  } else if (auth.role === "technician") {
    params.push(auth.userId);
    where.push(`assigned_to = $${params.length}`);
  }
  return where;
}

/** employee = los suyos, technician = los asignados, admin = todos; siempre dentro de su organización. */
export async function listTickets(auth: AuthContext, filters: ListTicketsFilters) {
  const params: unknown[] = [];
  const where = visibility(auth, params);

  if (filters.status) {
    params.push(filters.status);
    where.push(`status = $${params.length}`);
  }
  if (filters.priority) {
    params.push(filters.priority);
    where.push(`priority = $${params.length}`);
  }

  params.push(filters.limit);
  const { rows } = await pool.query(
    `select ${COLUMNS},
            (select full_name from users where id = tickets.reported_by) as reporter_name,
            (select full_name from users where id = tickets.assigned_to) as assignee_name
       from tickets
      where ${where.join(" and ")}
      order by created_at desc
      limit $${params.length}`,
    params,
  );
  return rows.map((r) => ({ ...r, sla: computeSla(r) }));
}

/** Devuelve 404 tanto si no existe como si no es visible, para no revelar que existe. */
export async function getTicketById(auth: AuthContext, id: string) {
  const params: unknown[] = [];
  const where = visibility(auth, params);
  params.push(id);
  where.push(`id = $${params.length}`);

  const { rows } = await pool.query(
    `select ${COLUMNS} from tickets where ${where.join(" and ")}`,
    params,
  );
  if (rows.length === 0) throw new ServiceError(404, "Ticket no encontrado");
  return rows[0];
}

export const MAX_COMMENT_LENGTH = 2000;
const MAX_COMMENTS_IN_DETAILS = 50;

export interface TicketComment {
  id: string;
  ticket_id: string;
  body: string;
  created_at: string;
  author_name: string;
  author_role: Role | null;
}

/**
 * Detalle completo de un ticket: el ticket, su solicitante, el técnico asignado y los últimos comentarios
 * (en orden cronológico). La visibilidad la decide `getTicketById`: si el ticket no existe o no es visible
 * para este usuario, se responde 404 sin distinguir ambos casos.
 */
export async function getTicketDetails(auth: AuthContext, id: string) {
  const ticket = await getTicketById(auth, id);

  const people = await pool.query(
    `select id, full_name from users where id = any($1::uuid[])`,
    [[ticket.reported_by, ticket.assigned_to].filter(Boolean)],
  );
  const nameOf = (userId: string | null) =>
    userId ? ((people.rows.find((p) => p.id === userId)?.full_name as string | undefined) ?? null) : null;

  const comments = await pool.query<TicketComment>(
    `select * from (
       select c.id, c.ticket_id, c.body, c.created_at,
              u.full_name as author_name, om.role as author_role
         from ticket_comments c
         join users u on u.id = c.author_id
         left join organization_members om
                on om.user_id = c.author_id and om.organization_id = $2
        where c.ticket_id = $1
        order by c.created_at desc
        limit ${MAX_COMMENTS_IN_DETAILS}
     ) recent
     order by created_at asc`,
    [ticket.id, auth.organizationId],
  );

  const eventRows = await pool.query(
    `select e.id, e.type, e.from_value, e.to_value, e.source, e.actor_role, e.created_at,
            u.full_name as actor_name
       from ticket_events e
       left join users u on u.id = e.actor_id
      where e.ticket_id = $1
      order by e.created_at asc, e.id
      limit 100`,
    [ticket.id],
  );
  // assigned / unassigned guardan ids de técnicos: se resuelven a nombres para mostrarlos.
  const ids = new Set<string>();
  for (const e of eventRows.rows) {
    if (e.type === "assigned" || e.type === "unassigned") {
      if (e.from_value) ids.add(e.from_value);
      if (e.to_value) ids.add(e.to_value);
    }
  }
  const names = ids.size
    ? await pool.query(`select id, full_name from users where id = any($1::uuid[])`, [[...ids]])
    : { rows: [] as { id: string; full_name: string }[] };
  const nameById = (v: string | null) => (v ? (names.rows.find((n) => n.id === v)?.full_name ?? null) : null);
  const events = eventRows.rows.map((e) => ({
    ...e,
    from_name: e.type === "assigned" || e.type === "unassigned" ? nameById(e.from_value) : null,
    to_name: e.type === "assigned" || e.type === "unassigned" ? nameById(e.to_value) : null,
  }));

  return {
    ...ticket,
    reporter_name: nameOf(ticket.reported_by),
    assignee_name: nameOf(ticket.assigned_to),
    comments: comments.rows,
    events,
    sla: computeSla(ticket),
  };
}

/**
 * Cambia el estado. Administrador: cualquier ticket de su organización. Técnico: solo los asignados a él.
 * Empleado: nunca. `resolved_at` lo mantiene un trigger de la base. Si el estado no cambia, no se registra evento.
 */
export async function updateTicketStatus(auth: AuthContext, id: string, status: Status, source: EventSource = "api") {
  if (auth.role === "employee") {
    throw new ServiceError(403, "Solo técnicos y administradores pueden cambiar el estado de un ticket");
  }
  const client = await pool.connect();
  try {
    await client.query("begin");
    const params: unknown[] = [];
    const where = visibility(auth, params);
    params.push(id);
    where.push(`id = $${params.length}`);
    const found = await client.query(`select ${COLUMNS} from tickets where ${where.join(" and ")} for update`, params);
    const current = found.rows[0];
    if (!current) throw new ServiceError(404, "Ticket no encontrado");
    if (current.status === "closed" && status !== "closed" && auth.role !== "admin") {
      throw new ServiceError(403, "Solo un administrador puede reabrir un ticket cerrado");
    }
    if (current.status === status) {
      await client.query("commit");
      return current;
    }
    const { rows } = await client.query(`update tickets set status = $1 where id = $2 returning ${COLUMNS}`, [
      status,
      current.id,
    ]);
    await insertEvent(client, auth, current.id, source, "status_changed", current.status, status);
    await client.query("commit");
    return rows[0];
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/** Asigna (o quita con `null`) el técnico de un ticket. Solo administradores; el técnico debe ser de la misma organización. */
export async function assignTicket(auth: AuthContext, id: string, assigneeId: string | null, source: EventSource = "api") {
  if (auth.role !== "admin") {
    throw new ServiceError(403, "Solo los administradores pueden asignar tickets");
  }
  const assignee = assigneeId ? assigneeId.toLowerCase() : null;
  const client = await pool.connect();
  try {
    await client.query("begin");
    const found = await client.query(
      `select ${COLUMNS} from tickets where organization_id = $1 and id = $2 for update`,
      [auth.organizationId, id],
    );
    const current = found.rows[0];
    if (!current) throw new ServiceError(404, "Ticket no encontrado");

    if (assignee) {
      const tech = await client.query(
        `select 1 from organization_members where organization_id = $1 and user_id = $2 and role = 'technician'`,
        [auth.organizationId, assignee],
      );
      if (tech.rowCount === 0) throw new ServiceError(400, "El usuario indicado no es un técnico de tu organización");
    }
    if ((current.assigned_to ?? null) === assignee) {
      await client.query("commit");
      return current;
    }
    const { rows } = await client.query(`update tickets set assigned_to = $1 where id = $2 returning ${COLUMNS}`, [
      assignee,
      current.id,
    ]);
    await insertEvent(client, auth, current.id, source, assignee ? "assigned" : "unassigned", current.assigned_to ?? null, assignee);
    await client.query("commit");
    return rows[0];
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/** Técnicos de la organización, para elegir a quién asignar. Solo administradores. */
export async function listTechnicians(auth: AuthContext) {
  if (auth.role !== "admin") throw new ServiceError(403, "Solo los administradores pueden consultar a los técnicos");
  const { rows } = await pool.query(
    `select u.id, u.full_name
       from organization_members om
       join users u on u.id = om.user_id
      where om.organization_id = $1 and om.role = 'technician'
      order by u.full_name`,
    [auth.organizationId],
  );
  return rows as { id: string; full_name: string }[];
}

/**
 * Agrega un comentario. Quien puede ver el ticket puede comentarlo (employee: los suyos, technician: los
 * asignados, admin: todos los de su organización). Autor y organización salen de la sesión, nunca del cuerpo.
 */
export async function addTicketComment(auth: AuthContext, ticketId: string, body: string): Promise<TicketComment> {
  const ticket = await getTicketById(auth, ticketId); // 404 si no existe o no es visible

  const { rows } = await pool.query(
    `insert into ticket_comments (ticket_id, author_id, body)
     values ($1, $2, $3)
     returning id, ticket_id, body, created_at`,
    [ticket.id, auth.userId, body],
  );
  return { ...rows[0], author_name: auth.fullName, author_role: auth.role };
}
