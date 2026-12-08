import { pool } from "../database/pg.js";
import type { AuthContext } from "../types/auth.js";
import { visibility } from "./tickets.js";

const ACTIVE = ["open", "in_progress", "on_hold"];

/**
 * Métricas de soporte con la misma visibilidad que el listado de tickets:
 * admin = toda la organización, técnico = los asignados a él, empleado = los que reportó.
 */
export async function getStats(auth: AuthContext) {
  const params: unknown[] = [];
  const where = visibility(auth, params).join(" and ");

  const [byStatus, byPriority, resolution, daily, byAssignee] = await Promise.all([
    pool.query<{ status: string; n: number }>(
      `select status, count(*)::int as n from tickets where ${where} group by status`,
      params,
    ),
    pool.query<{ priority: string; n: number }>(
      `select priority, count(*)::int as n from tickets where ${where} group by priority`,
      params,
    ),
    pool.query<{ avg_hours: number | null; n: number }>(
      `select (avg(extract(epoch from (resolved_at - created_at))) / 3600)::float as avg_hours, count(*)::int as n
         from tickets where ${where} and resolved_at is not null`,
      params,
    ),
    pool.query<{ day: string; created: number; resolved: number }>(
      `select to_char(current_date - g, 'YYYY-MM-DD') as day,
              (select count(*)::int from tickets where ${where} and created_at::date = current_date - g) as created,
              (select count(*)::int from tickets where ${where} and resolved_at::date = current_date - g) as resolved
         from generate_series(0, 29) g
        order by g desc`,
      params,
    ),
    auth.role === "admin"
      ? pool.query<{ name: string | null; n: number }>(
          `select (select full_name from users where id = tickets.assigned_to) as name, count(*)::int as n
             from tickets
            where ${where} and status = any($${params.length + 1}::text[])
            group by assigned_to
            order by n desc`,
          [...params, ACTIVE],
        )
      : Promise.resolve({ rows: [] as { name: string | null; n: number }[] }),
  ]);

  const status = Object.fromEntries(byStatus.rows.map((r) => [r.status, r.n])) as Record<string, number>;
  const count = (s: string) => status[s] ?? 0;
  const total = byStatus.rows.reduce((sum, r) => sum + r.n, 0);

  return {
    scope: auth.role === "admin" ? "organization" : auth.role === "technician" ? "assigned" : "mine",
    totals: {
      total,
      active: ACTIVE.reduce((sum, s) => sum + count(s), 0),
      resolved: count("resolved") + count("closed"),
      unassigned: auth.role === "admin" ? (byAssignee.rows.find((r) => r.name === null)?.n ?? 0) : null,
    },
    byStatus: ["open", "in_progress", "on_hold", "resolved", "closed"].map((s) => ({ status: s, count: count(s) })),
    byPriority: ["low", "medium", "high", "critical"].map((p) => ({
      priority: p,
      count: byPriority.rows.find((r) => r.priority === p)?.n ?? 0,
    })),
    byAssignee: byAssignee.rows.map((r) => ({ name: r.name ?? "Sin asignar", count: r.n })),
    avgResolutionHours: resolution.rows[0]?.avg_hours ?? null,
    resolvedWithDate: resolution.rows[0]?.n ?? 0,
    daily: daily.rows,
  };
}
