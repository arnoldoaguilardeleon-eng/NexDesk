import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, Columns3, Loader2 } from 'lucide-react'
import { apiFetch, ApiError } from '../lib/api'
import type { Profile, Ticket, TicketDetails, TicketStatus } from '../types'

const STATUS_LABEL: Record<TicketStatus, string> = {
  open: 'Abierto',
  in_progress: 'En progreso',
  on_hold: 'En espera',
  resolved: 'Resuelto',
  closed: 'Cerrado',
}
const PRIORITY_LABEL: Record<string, string> = { low: 'Baja', medium: 'Media', high: 'Alta', critical: 'Crítica' }
const STATUSES = Object.keys(STATUS_LABEL) as TicketStatus[]
const SLA_LABEL = {
  ok: 'En tiempo',
  at_risk: 'En riesgo',
  breached: 'Vencido',
  met: 'Cumplido',
  missed: 'Incumplido',
  none: 'Sin dato',
}
const SLA_COLOR = {
  ok: 'text-slate-500',
  at_risk: 'text-amber-600',
  breached: 'text-red-600',
  met: 'text-emerald-600',
  missed: 'text-red-600',
  none: 'text-slate-500',
}

interface Technician {
  id: string
  fullName: string
  role: string
}

function errMsg(e: unknown): string {
  return e instanceof ApiError ? e.message : 'Error inesperado'
}
function fmt(d: string): string {
  return new Date(d).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })
}

export default function Tickets({
  profile,
  onBack,
  initialId,
  initialNumber,
  onOpenBoard,
}: {
  profile: Profile
  onBack: () => void
  initialId?: string | null
  initialNumber?: number | null
  onOpenBoard: () => void
}) {
  const [tickets, setTickets] = useState<Ticket[]>([])
  const [filter, setFilter] = useState<TicketStatus | ''>('')
  const [loading, setLoading] = useState(true)
  const [selectedId, setSelectedId] = useState<string | null>(initialId ?? null)
  const [detail, setDetail] = useState<TicketDetails | null>(null)
  // Al llegar desde un enlace del chat (#12) solo se conoce el número: se resuelve al cargar la lista.
  const [pendingNumber, setPendingNumber] = useState<number | null>(initialNumber ?? null)
  const [technicians, setTechnicians] = useState<Technician[]>([])
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isAdmin = profile.role === 'admin'
  const canChangeStatus = profile.role !== 'employee'

  const loadList = useCallback(async () => {
    setTickets(await apiFetch<Ticket[]>(`/tickets?limit=100${filter ? `&status=${filter}` : ''}`))
  }, [filter])

  const loadDetail = useCallback(async (id: string) => {
    setDetail(await apiFetch<TicketDetails>(`/tickets/${id}`))
  }, [])

  useEffect(() => {
    setLoading(true)
    loadList()
      .catch((e) => setError(errMsg(e)))
      .finally(() => setLoading(false))
  }, [loadList])

  useEffect(() => {
    if (pendingNumber === null || tickets.length === 0) return
    const found = tickets.find((t) => Number(t.number) === pendingNumber)
    if (found) setSelectedId(found.id)
    setPendingNumber(null)
  }, [tickets, pendingNumber])

  useEffect(() => {
    if (!isAdmin) return
    apiFetch<{ members: Technician[] }>('/members')
      .then((r) => setTechnicians(r.members.filter((m) => m.role === 'technician')))
      .catch(() => {})
  }, [isAdmin])

  useEffect(() => {
    if (!selectedId) return setDetail(null)
    setError(null)
    loadDetail(selectedId).catch((e) => setError(errMsg(e)))
  }, [selectedId, loadDetail])

  async function run(action: () => Promise<unknown>) {
    if (!selectedId) return
    setBusy(true)
    setError(null)
    try {
      await action()
      await Promise.all([loadDetail(selectedId), loadList()])
    } catch (e) {
      setError(errMsg(e))
    } finally {
      setBusy(false)
    }
  }

  const changeStatus = (status: TicketStatus) =>
    run(() => apiFetch(`/tickets/${selectedId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }))
  const assign = (assigneeId: string) =>
    run(() =>
      apiFetch(`/tickets/${selectedId}/assignee`, {
        method: 'PUT',
        body: JSON.stringify({ assigneeId: assigneeId || null }),
      }),
    )
  const addComment = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => {
      await apiFetch(`/tickets/${selectedId}/comments`, { method: 'POST', body: JSON.stringify({ body: comment }) })
      setComment('')
    })
  }

  const field =
    'mt-1.5 h-11 w-full rounded-full border border-line bg-white px-4 text-[15px] outline-none transition-colors duration-200 focus:border-brand'

  const timeline = detail
    ? [
        ...detail.comments.map((c) => ({ at: c.created_at, kind: 'comment' as const, c })),
        ...detail.events.map((ev) => ({ at: ev.created_at, kind: 'event' as const, ev })),
      ].sort((a, b) => a.at.localeCompare(b.at))
    : []

  function eventText(ev: TicketDetails['events'][number]): string {
    const who = `${ev.actor_name ?? 'Sistema'}${ev.source === 'mcp' ? ' (vía asistente)' : ''}`
    switch (ev.type) {
      case 'created':
        return `${who} creó el ticket`
      case 'status_changed':
        return `${who} cambió el estado: ${STATUS_LABEL[ev.from_value as TicketStatus] ?? ev.from_value} → ${STATUS_LABEL[ev.to_value as TicketStatus] ?? ev.to_value}`
      case 'assigned':
        return `${who} asignó el ticket a ${ev.to_name ?? 'un técnico'}`
      case 'unassigned':
        return `${who} quitó la asignación${ev.from_name ? ` de ${ev.from_name}` : ''}`
      default:
        return `${who} actualizó el ticket`
    }
  }

  return (
    <div className="min-h-screen bg-page p-4 text-ink">
      <div className="mx-auto max-w-6xl space-y-4">
        <div className="flex items-center justify-between">
          <button onClick={onBack} className="flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900">
            <ArrowLeft className="size-4" /> Volver al chat
          </button>
          <button onClick={onOpenBoard} className="flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900">
            <Columns3 className="size-4" /> Ver tablero
          </button>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="rounded-panel border border-line bg-white p-5 shadow-card">
            <div className="flex items-center justify-between gap-3">
              <h1 className="text-xl font-black">Tickets</h1>
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value as TicketStatus | '')}
                className="h-9 rounded-full border border-line bg-white px-3 text-sm"
              >
                <option value="">Todos</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            </div>
            {loading && <Loader2 className="mt-4 size-5 animate-spin text-slate-500" />}
            {!loading && tickets.length === 0 && <p className="mt-4 text-sm text-slate-500">No hay tickets.</p>}
            <ul className="mt-3 divide-y divide-line">
              {tickets.map((t) => (
                <li key={t.id}>
                  <button
                    onClick={() => setSelectedId(t.id)}
                    className={`w-full py-3 text-left transition-colors duration-200 hover:bg-page ${selectedId === t.id ? 'bg-brand-soft' : ''}`}
                  >
                    <div className="truncate font-bold">
                      #{t.number} · {t.title}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {STATUS_LABEL[t.status]} · {PRIORITY_LABEL[t.priority]} · {t.assignee_name ?? 'Sin asignar'}
                      {(t.sla.state === 'at_risk' || t.sla.state === 'breached') && (
                        <span className={`font-bold ${SLA_COLOR[t.sla.state]}`}> · SLA {SLA_LABEL[t.sla.state]}</span>
                      )}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-panel border border-line bg-white p-5 shadow-card">
            {!detail && <p className="text-sm text-slate-500">Selecciona un ticket para ver su detalle.</p>}
            {detail && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-xl font-black">
                    #{detail.number} · {detail.title}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {detail.category} · prioridad {PRIORITY_LABEL[detail.priority]} · reportó {detail.reporter_name ?? '—'} ·{' '}
                    {fmt(detail.created_at)}
                  </p>
                  <p className="mt-3 whitespace-pre-wrap text-[15px]">{detail.description}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    SLA: <span className={`font-bold ${SLA_COLOR[detail.sla.state]}`}>{SLA_LABEL[detail.sla.state]}</span> · objetivo{' '}
                    {detail.sla.targetHours} h · vence {fmt(detail.sla.dueAt)}
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm font-medium">
                    Estado
                    {canChangeStatus && (detail.status !== 'closed' || isAdmin) ? (
                      <select
                        value={detail.status}
                        disabled={busy}
                        onChange={(e) => void changeStatus(e.target.value as TicketStatus)}
                        className={field}
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {STATUS_LABEL[s]}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="mt-1.5 text-[15px]">
                        {STATUS_LABEL[detail.status]}
                        {canChangeStatus && detail.status === 'closed' && (
                          <span className="mt-1 block text-xs text-slate-500">Solo un administrador puede reabrirlo</span>
                        )}
                      </div>
                    )}
                  </label>
                  <label className="block text-sm font-medium">
                    Asignado a
                    {isAdmin ? (
                      <select
                        value={detail.assigned_to ?? ''}
                        disabled={busy}
                        onChange={(e) => void assign(e.target.value)}
                        className={field}
                      >
                        <option value="">Sin asignar</option>
                        {technicians.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.fullName}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="mt-1.5 text-[15px]">{detail.assignee_name ?? 'Sin asignar'}</div>
                    )}
                  </label>
                </div>

                <div>
                  <h3 className="text-sm font-black">Actividad</h3>
                  <ul className="mt-2 space-y-2">
                    {timeline.map((item) =>
                      item.kind === 'comment' ? (
                        <li key={`c-${item.c.id}`} className="rounded-card bg-page p-3 text-sm">
                          <div className="text-xs text-slate-500">
                            {item.c.author_name} · {fmt(item.at)}
                          </div>
                          <div className="mt-1 whitespace-pre-wrap">{item.c.body}</div>
                        </li>
                      ) : (
                        <li key={`e-${item.ev.id}`} className="text-xs text-slate-500">
                          {fmt(item.at)} · {eventText(item.ev)}
                        </li>
                      ),
                    )}
                  </ul>
                </div>

                <form onSubmit={addComment} className="flex gap-2">
                  <input
                    required
                    maxLength={2000}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Escribe un comentario"
                    className="h-11 min-w-0 flex-1 rounded-full border border-line bg-white px-4 text-[15px] outline-none focus:border-brand"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="h-11 rounded-full bg-brand px-5 text-[15px] font-bold text-white hover:bg-brand-strong disabled:opacity-60"
                  >
                    Comentar
                  </button>
                </form>
              </div>
            )}
            {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
          </div>
        </div>
      </div>
    </div>
  )
}
