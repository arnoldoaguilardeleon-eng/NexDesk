import type { Pool, PoolClient } from "pg";
import { pool } from "../database/pg.js";
import type { AuthContext } from "../types/auth.js";

/** Límites por plan (tabla del README). Se validan siempre en el backend. */
export const PLAN_LIMITS = {
  free: { users: 3, ticketsPerMonth: 30, messagesPerDay: 20 },
  pro: { users: 10, ticketsPerMonth: 200, messagesPerDay: 100 },
} as const;

export type Plan = keyof typeof PLAN_LIMITS;

/** Solo una suscripción Pro activa recibe los límites Pro; cualquier otro caso cae a Free. */
export function effectivePlan(plan: string | null | undefined, status: string | null | undefined): Plan {
  return plan === "pro" && status === "active" ? "pro" : "free";
}

export async function limitsForOrganization(db: Pool | PoolClient, organizationId: string) {
  const { rows } = await db.query<{ plan: string; status: string }>(
    `select plan, status from subscriptions where organization_id = $1`,
    [organizationId],
  );
  const plan = effectivePlan(rows[0]?.plan, rows[0]?.status);
  return { plan, limits: PLAN_LIMITS[plan] };
}

/**
 * Reserva un mensaje del día para el usuario. La comprobación y el incremento son una sola
 * sentencia, así que dos peticiones simultáneas no pueden pasarse del tope.
 */
export async function consumeChatMessage(auth: AuthContext) {
  const { plan, limits } = await limitsForOrganization(pool, auth.organizationId);

  const { rows } = await pool.query<{ messages_count: number }>(
    `insert into chat_usage_daily (user_id, organization_id, day, messages_count)
     values ($1, $2, current_date, 1)
     on conflict (user_id, organization_id, day)
     do update set messages_count = chat_usage_daily.messages_count + 1
       where chat_usage_daily.messages_count < $3
     returning messages_count`,
    [auth.userId, auth.organizationId, limits.messagesPerDay],
  );

  return { allowed: rows.length > 0, plan, limit: limits.messagesPerDay };
}

/** Devuelve el mensaje reservado cuando el turno falló (p. ej. el proveedor de IA no respondió). */
export async function refundChatMessage(auth: AuthContext) {
  await pool.query(
    `update chat_usage_daily
        set messages_count = greatest(messages_count - 1, 0)
      where user_id = $1 and organization_id = $2 and day = current_date`,
    [auth.userId, auth.organizationId],
  );
}
