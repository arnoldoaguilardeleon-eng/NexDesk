import { useEffect, useState } from 'react'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { apiFetch, ApiError } from '../lib/api'
import type { Profile, Stats } from '../types'

const STATUS_LABEL: Record<string, string> = {
  open: 'Abierto',
  in_progress: 'En progreso',
  on_hold: 'En espera',
  resolved: 'Resuelto',
  closed: 'Cerrado',
}
const PRIORITY_LABEL: Record<string, string> = { low: 'Baja', medium: 'Media', high: 'Alta', critical: 'Crítica' }
const SCOPE_LABEL = {
  organization: 'Toda la organización',
  assigned: 'Tickets asignados a ti',
  mine: 'Tickets que reportaste',
}

function formatHours(h: number | null): string {
  if (h === null) return '—'
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`
  if (h < 48) return `${h.toFixed(1)} h`
  return `${(h / 24).toFixed(1)} días`
}

function Card({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-card border border-line bg-white p-4 shadow-card">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-3xl font-semibold">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  )
}

function BarList({ title, items }: { title: string; items: { label: string; value: number }[] }) {
  const max = Math.max(1, ...items.map((i) => i.value))
  return (
    <div className="rounded-panel border border-line bg-white p-5 shadow-card">
      <h2 className="text-sm font-semibold">{title}</h2>
      {items.length === 0 && <p className="mt-3 text-sm text-slate-500">Sin datos.</p>}
      <ul className="mt-3 space-y-2.5">
        {items.map((i) => (
          <li key={i.label}>
            <div className="flex justify-between text-xs">
              <span className="truncate">{i.label}</span>
              <span className="font-semibold">{i.value}</span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-page">
              <div className="h-2 rounded-full bg-brand" style={{ width: `${(i.value / max) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

function DailyChart({ daily }: { daily: Stats['daily'] }) {
  const W = 600
  const H = 150
  const slot = W / daily.length
  const max = Math.max(1, ...daily.flatMap((d) => [d.created, d.resolved]))
  const h = (n: number) => (n / max) * (H - 10)
  const short = (d: string) => d.slice(5).replace('-', '/')
  return (
    <div className="rounded-panel border border-line bg-white p-5 shadow-card">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Últimos 30 días</h2>
        <div className="flex gap-3 text-xs text-slate-500">
          <span className="flex items-center gap-1">
            <span className="size-2 rounded-full bg-brand" /> Creados
          </span>
          <span className="flex items-center gap-1">
            <span className="size-2 rounded-full bg-ok" /> Resueltos
          </span>
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H + 18}`} className="mt-3 w-full" role="img" aria-label="Tickets creados y resueltos por día">
        <line x1="0" y1={H} x2={W} y2={H} stroke="var(--color-line)" />
        {daily.map((d, i) => (
          <g key={d.day}>
            <title>{`${short(d.day)}: ${d.created} creados, ${d.resolved} resueltos`}</title>
            <rect x={i * slot + 2} y={H - h(d.created)} width={slot / 2 - 2} height={h(d.created)} rx="2" fill="var(--color-brand)" />
            <rect x={i * slot + slot / 2} y={H - h(d.resolved)} width={slot / 2 - 2} height={h(d.resolved)} rx="2" fill="var(--color-ok)" />
          </g>
        ))}
        <text x="0" y={H + 14} fontSize="10" fill="var(--color-ink)" opacity="0.6">
          {short(daily[0]!.day)}
        </text>
        <text x={W} y={H + 14} fontSize="10" fill="var(--color-ink)" opacity="0.6" textAnchor="end">
          {short(daily[daily.length - 1]!.day)}
        </text>
      </svg>
    </div>
  )
}

export default function Dashboard({ profile, onBack }: { profile: Profile; onBack: () => void }) {
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    apiFetch<Stats>('/stats')
      .then(setStats)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Error inesperado'))
  }, [])

  return (
    <div className="p-4 text-ink md:p-8">
      <div className="mx-auto max-w-5xl space-y-4">
        <button onClick={onBack} className="hidden items-center gap-2 text-sm text-slate-600 hover:text-slate-900">
          <ArrowLeft className="size-4" /> Volver al chat
        </button>
        <div>
          <h1 className="text-2xl font-semibold">Panel de soporte</h1>
          {stats && (
            <p className="text-sm text-slate-500">
              {SCOPE_LABEL[stats.scope]} · {profile.fullName}
            </p>
          )}
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        {!stats && !error && <Loader2 className="size-5 animate-spin text-slate-500" />}
        {stats && (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <Card label="Total de tickets" value={stats.totals.total} />
              <Card label="Activos" value={stats.totals.active} hint="Abiertos, en progreso o en espera" />
              <Card label="Resueltos" value={stats.totals.resolved} />
              {stats.totals.unassigned !== null && (
                <Card label="Sin asignar" value={stats.totals.unassigned} hint="Solo tickets activos" />
              )}
              <Card
                label="Tiempo medio de resolución"
                value={formatHours(stats.avgResolutionHours)}
                hint={stats.resolvedWithDate ? `Con ${stats.resolvedWithDate} ticket(s) resueltos` : 'Aún sin tickets resueltos'}
              />
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <BarList title="Por estado" items={stats.byStatus.map((s) => ({ label: STATUS_LABEL[s.status] ?? s.status, value: s.count }))} />
              <BarList title="Por prioridad" items={stats.byPriority.map((p) => ({ label: PRIORITY_LABEL[p.priority] ?? p.priority, value: p.count }))} />
            </div>
            {profile.role === 'admin' && (
              <BarList title="Carga activa por técnico" items={stats.byAssignee.map((a) => ({ label: a.name, value: a.count }))} />
            )}
            <div className="rounded-panel border border-line bg-white p-5 shadow-card">
              <h2 className="text-sm font-semibold">Cumplimiento de SLA</h2>
              <p className="mt-1 text-xs text-slate-500">
                Objetivo de resolución:{' '}
                {(['critical', 'high', 'medium', 'low'] as const)
                  .map((p) => `${PRIORITY_LABEL[p]} ${stats.sla.targets[p]} h`)
                  .join(' · ')}
              </p>
              <div className="mt-3 grid grid-cols-3 gap-3">
                <Card label="Vencidos" value={stats.sla.breached} hint="Activos fuera de plazo" />
                <Card label="En riesgo" value={stats.sla.atRisk} hint="Consumieron 75 % del plazo" />
                <Card
                  label="Cumplimiento"
                  value={stats.sla.compliancePct === null ? '—' : `${stats.sla.compliancePct} %`}
                  hint={`${stats.sla.met} a tiempo · ${stats.sla.missed} tarde`}
                />
              </div>
              {stats.sla.alerts.length > 0 && (
                <ul className="mt-4 divide-y divide-line">
                  {stats.sla.alerts.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <span className="min-w-0 truncate">
                        <span className="font-semibold">#{a.number}</span> · {a.title}
                        <span className="text-xs text-slate-500">
                          {' '}
                          · {PRIORITY_LABEL[a.priority]} · {a.assignee ?? 'Sin asignar'}
                        </span>
                      </span>
                      <span className={`shrink-0 text-xs font-semibold ${a.state === 'breached' ? 'text-red-600' : 'text-amber-600'}`}>
                        {a.state === 'breached' ? 'Vencido' : 'En riesgo'} · {new Date(a.dueAt).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <DailyChart daily={stats.daily} />
          </>
        )}
      </div>
    </div>
  )
}
