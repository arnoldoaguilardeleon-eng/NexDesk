import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, List, Loader2 } from 'lucide-react'
import { apiFetch, ApiError } from '../lib/api'
import type { Profile, Ticket, TicketStatus } from '../types'

const COLUMNS: { status: TicketStatus; label: string }[] = [
  { status: 'open', label: 'Abierto' },
  { status: 'in_progress', label: 'En progreso' },
  { status: 'on_hold', label: 'En espera' },
  { status: 'resolved', label: 'Resuelto' },
  { status: 'closed', label: 'Cerrado' },
]
const PRIORITY_LABEL: Record<string, string> = { low: 'Baja', medium: 'Media', high: 'Alta', critical: 'Crítica' }
const PRIORITY_BORDER: Record<string, string> = {
  low: 'border-l-slate-300',
  medium: 'border-l-brand',
  high: 'border-l-amber-500',
  critical: 'border-l-red-600',
}

interface Props {
  profile: Profile
  onBack: () => void
  onOpenList: () => void
  onOpenTicket: (id: string) => void
}

export default function Board({ profile, onBack, onOpenList, onOpenTicket }: Props) {
  const [tickets, setTickets] = useState<Ticket[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const [overCol, setOverCol] = useState<TicketStatus | null>(null)

  // Solo administradores y técnicos cambian el estado; el servidor lo vuelve a validar.
  const canMove = profile.role !== 'employee'
  // Un ticket cerrado solo lo reabre un administrador.
  const movable = (t: Ticket) => canMove && (t.status !== 'closed' || profile.role === 'admin')

  const load = useCallback(async () => {
    setTickets(await apiFetch<Ticket[]>('/tickets?limit=100'))
  }, [])

  useEffect(() => {
    load()
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Error inesperado'))
      .finally(() => setLoading(false))
  }, [load])

  async function move(id: string, status: TicketStatus) {
    const current = tickets.find((t) => t.id === id)
    if (!current || current.status === status) return
    setError(null)
    setTickets((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)))
    try {
      await apiFetch(`/tickets/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) })
      await load()
    } catch (e) {
      setTickets((prev) => prev.map((t) => (t.id === id ? { ...t, status: current.status } : t)))
      setError(e instanceof ApiError ? e.message : 'No se pudo mover el ticket')
    }
  }

  return (
    <div className="min-h-screen bg-page p-4 text-ink">
      <div className="mx-auto max-w-[1400px] space-y-4">
        <div className="flex items-center justify-between">
          <button onClick={onBack} className="flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900">
            <ArrowLeft className="size-4" /> Volver al chat
          </button>
          <button onClick={onOpenList} className="flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900">
            <List className="size-4" /> Ver lista
          </button>
        </div>
        <div>
          <h1 className="text-2xl font-black">Tablero de tickets</h1>
          <p className="text-sm text-slate-500">
            {canMove ? 'Arrastra una tarjeta a otra columna para cambiar su estado.' : 'Vista de tus tickets por estado.'}
          </p>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        {loading && <Loader2 className="size-5 animate-spin text-slate-500" />}
        {!loading && (
          <div className="flex gap-3 overflow-x-auto pb-4">
            {COLUMNS.map((col) => {
              const items = tickets.filter((t) => t.status === col.status)
              return (
                <section
                  key={col.status}
                  onDragOver={(e) => {
                    if (!canMove || !dragId) return
                    e.preventDefault()
                    setOverCol(col.status)
                  }}
                  onDragLeave={() => setOverCol((c) => (c === col.status ? null : c))}
                  onDrop={(e) => {
                    e.preventDefault()
                    setOverCol(null)
                    if (dragId) void move(dragId, col.status)
                    setDragId(null)
                  }}
                  className={`w-72 shrink-0 rounded-panel border bg-white p-3 shadow-card transition-colors duration-200 ${
                    overCol === col.status ? 'border-brand bg-brand-soft' : 'border-line'
                  }`}
                >
                  <h2 className="flex items-center justify-between px-1 text-sm font-black">
                    {col.label}
                    <span className="rounded-full bg-page px-2 py-0.5 text-xs font-bold text-slate-600">{items.length}</span>
                  </h2>
                  <ul className="mt-3 space-y-2">
                    {items.length === 0 && <li className="px-1 py-3 text-xs text-slate-400">Sin tickets</li>}
                    {items.map((t) => (
                      <li
                        key={t.id}
                        draggable={movable(t)}
                        onDragStart={() => setDragId(t.id)}
                        onDragEnd={() => {
                          setDragId(null)
                          setOverCol(null)
                        }}
                        className={`rounded-card border border-line border-l-4 bg-white p-3 text-sm shadow-card ${PRIORITY_BORDER[t.priority] ?? ''} ${
                          movable(t) ? 'cursor-grab active:cursor-grabbing' : ''
                        } ${dragId === t.id ? 'opacity-50' : ''}`}
                      >
                        <button onClick={() => onOpenTicket(t.id)} className="w-full text-left">
                          <div className="font-bold">
                            #{t.number} · {t.title}
                          </div>
                          <div className="mt-1 text-xs text-slate-500">
                            {PRIORITY_LABEL[t.priority]} · {t.assignee_name ?? 'Sin asignar'}
                            {t.sla.state === 'breached' && <span className="font-bold text-red-600"> · SLA vencido</span>}
                            {t.sla.state === 'at_risk' && <span className="font-bold text-amber-600"> · SLA en riesgo</span>}
                          </div>
                        </button>
                        {movable(t) && (
                          <select
                            value={t.status}
                            onChange={(e) => void move(t.id, e.target.value as TicketStatus)}
                            aria-label={`Mover el ticket ${t.number}`}
                            className="mt-2 h-8 w-full rounded-full border border-line bg-white px-3 text-xs"
                          >
                            {COLUMNS.map((c) => (
                              <option key={c.status} value={c.status}>
                                Mover a: {c.label}
                              </option>
                            ))}
                          </select>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
