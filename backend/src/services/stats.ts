import { pool } from "../database/pg.js";
import type { AuthContext } from "../types/auth.js";
import { SLA_HOURS, computeSla } from "./sla.js";
import { visibility } from "./tickets.js";

const ACTIVE = ["open", "in_progress", "on_hold"];

/**
 * Métricas de soporte con la misma visibilidad que el listado de tickets:
 * admin = toda la organización, técnico = los asignados a él, empleado = los que reportó.
 */
export async function getStats(auth: AuthContext) {
  const params: unknown[] = [];
  const where = visibility(auth, params).join(" and ");

  const [byStatus, byPriority, resolution, daily, byAssignee, slaRows] = await Promise.all([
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
    pool.query<{
      id: string;
      number: string;
      title: string;
      priority: string;
      status: string;
      created_at: Date;
      resolved_at: Date | null;
      assignee_name: string | null;
    }>(
      `select id, number, title, priority, status, created_at, resolved_at,
              (select full_name from users where id = tickets.assigned_to) as assignee_name
         from tickets where ${where}
        order by created_at desc
        limit 5000`,
      params,
    ),
  ]);

  const withSla = slaRows.rows.map((r) => ({ ...r, sla: computeSla(r) }));
  const countState = (s: string) => withSla.filter((t) => t.sla.state === s).length;
  const met = countState("met");
  const missed = countState("missed");
  const alerts = withSla
    .filter((t) => t.sla.state === "breached" || t.sla.state === "at_risk")
    .sort((a, b) =>
      a.sla.state === b.sla.state ? a.sla.dueAt.localeCompare(b.sla.dueAt) : a.sla.state === "breached" ? -1 : 1,
    )
    .slice(0, 8)
    .map((t) => ({
      id: t.id,
      number: Number(t.number),
      title: t.title,
      priority: t.priority,
      state: t.sla.state,
      dueAt: t.sla.dueAt,
      assignee: t.assignee_name,
    }));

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
    sla: {
      targets: SLA_HOURS,
      breached: countState("breached"),
      atRisk: countState("at_risk"),
      met,
      missed,
      compliancePct: met + missed > 0 ? Math.round((met / (met + missed)) * 100) : null,
      alerts,
    },
  };
}
