import { pool } from "../database/pg.js";
import type { AuthContext } from "../types/auth.js";

/** Límites ilustrativos del Avance 1 (se validan siempre en el backend). */
const PLAN_LIMITS = {
  free: { users: 3, ticketsPerMonth: 30, messagesPerDay: 20 },
  pro: { users: 10, ticketsPerMonth: 200, messagesPerDay: 100 },
} as const;

export async function getMyAccount(auth: AuthContext) {
  const [org, usage, tickets] = await Promise.all([
    pool.query(
      `select o.name as organization_name, s.plan, s.status
         from organizations o
         left join subscriptions s on s.organization_id = o.id
        where o.id = $1`,
      [auth.organizationId],
    ),
    pool.query(
      `select messages_count from chat_usage_daily
        where user_id = $1 and organization_id = $2 and day = current_date`,
      [auth.userId, auth.organizationId],
    ),
    pool.query(
      `select count(*)::int as n from tickets
        where organization_id = $1 and created_at >= date_trunc('month', now())`,
      [auth.organizationId],
    ),
  ]);

  const plan = (org.rows[0]?.plan ?? "free") as keyof typeof PLAN_LIMITS;
  return {
    user: { id: auth.userId, fullName: auth.fullName, email: auth.email },
    role: auth.role,
    organization: { id: auth.organizationId, name: org.rows[0]?.organization_name ?? null },
    subscription: { plan, status: org.rows[0]?.status ?? "active", limits: PLAN_LIMITS[plan] },
    usage: {
      messagesToday: usage.rows[0]?.messages_count ?? 0,
      ticketsThisMonth: tickets.rows[0]?.n ?? 0,
    },
  };
}
