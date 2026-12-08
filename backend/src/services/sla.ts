/** Objetivo de resolución por prioridad, en horas desde que se crea el ticket. Se pasa a tablas por organización en una v2. */
export const SLA_HOURS: Record<string, number> = { critical: 4, high: 8, medium: 24, low: 72 };

/** Un ticket activo pasa a "en riesgo" al consumir este porcentaje de su objetivo. */
const AT_RISK_FRACTION = 0.75;

export type SlaState = "ok" | "at_risk" | "breached" | "met" | "missed" | "none";

export interface Sla {
  targetHours: number;
  dueAt: string;
  state: SlaState;
}

interface SlaInput {
  priority: string;
  status: string;
  created_at: Date | string;
  resolved_at: Date | string | null;
}

/**
 * Activo: ok / at_risk / breached según el tiempo consumido.
 * Resuelto o cerrado: met / missed según resolved_at (none si el ticket no tiene esa fecha, como los anteriores a la migración 002).
 */
export function computeSla(t: SlaInput, now: Date = new Date()): Sla {
  const targetHours = SLA_HOURS[t.priority] ?? SLA_HOURS.medium!;
  const created = new Date(t.created_at).getTime();
  const due = created + targetHours * 3_600_000;
  const dueAt = new Date(due).toISOString();

  if (t.status === "resolved" || t.status === "closed") {
    if (!t.resolved_at) return { targetHours, dueAt, state: "none" };
    return { targetHours, dueAt, state: new Date(t.resolved_at).getTime() <= due ? "met" : "missed" };
  }
  const nowMs = now.getTime();
  if (nowMs > due) return { targetHours, dueAt, state: "breached" };
  if (nowMs > created + AT_RISK_FRACTION * targetHours * 3_600_000) return { targetHours, dueAt, state: "at_risk" };
  return { targetHours, dueAt, state: "ok" };
}
