import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ClipboardList, CreditCard, LayoutDashboard, Loader2, LogOut, MessageSquarePlus, Send, Trash2, User, Users, Wrench } from 'lucide-react'
import MessageText from './MessageText'
import { supabase } from '../lib/supabase'
import { apiFetch, ApiError } from '../lib/api'
import type { ChatTurnResult, Conversation, Profile, Role, StoredMessage, ToolUse } from '../types'

interface UiMessage {
  key: string
  role: 'user' | 'assistant'
  content: string
  toolsUsed?: ToolUse[]
  failed?: boolean
}

interface BillingStatus {
  plan: 'free' | 'pro'
  status: string
  active: boolean
  currentPeriodEnd: string | null
}

const ROLE_LABEL: Record<Role, string> = {
  admin: 'Administrador',
  technician: 'Técnico',
  employee: 'Empleado',
}

// Preguntas de ejemplo según el rol: solo cosas que ese rol puede hacer con las herramientas MCP.
const SUGGESTIONS: Record<Role, string[]> = {
  employee: [
    'Muéstrame mis tickets',
    'Crea un ticket: mi laptop no enciende y es urgente',
    '¿Cuál es el estado de mi ticket más reciente?',
    '¿Quién soy y cuál es mi rol?',
  ],
  technician: [
    '¿Qué tickets tengo asignados?',
    '¿Cuáles de mis tickets están vencidos o en riesgo de SLA?',
    '¿Cómo va mi carga de trabajo?',
    '¿Quién soy y cuál es mi rol?',
  ],
  admin: [
    '¿Cómo va el soporte?',
    '¿Qué tickets están vencidos o en riesgo de SLA?',
    '¿Qué tickets están sin asignar?',
    'Muéstrame los técnicos disponibles',
  ],
}

function errMsg(e: unknown): string {
  return e instanceof ApiError ? e.message : 'Error inesperado'
}

function isTurnResult(body: unknown): body is ChatTurnResult {
  return (
    typeof body === 'object' &&
    body !== null &&
    typeof (body as { reply?: unknown }).reply === 'string' &&
    'failed' in body
  )
}

/** El historial trae mensajes de herramientas y llamadas sin texto: solo se muestra lo que el usuario debe leer. */
function toUi(rows: StoredMessage[]): UiMessage[] {
  return rows.flatMap((m) =>
    m.role === 'tool' || m.content.trim() === ''
      ? []
      : [{ key: m.id, role: m.role as 'user' | 'assistant', content: m.content }],
  )
}

export default function Chat({
  profile,
  onOpenMembers,
  onOpenTickets,
  onOpenDashboard,
  onOpenAccount,
  onOpenTicketNumber,
}: {
  profile: Profile
  onOpenMembers: () => void
  onOpenTickets: () => void
  onOpenDashboard: () => void
  onOpenAccount: () => void
  onOpenTicketNumber: (n: number) => void
}) {
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [messages, setMessages] = useState<UiMessage[]>([])
  const [loadingList, setLoadingList] = useState(true)
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [sending, setSending] = useState(false)
  const [input, setInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [billingStatus, setBillingStatus] = useState<BillingStatus | null>(null)
  const [checkoutLoading, setCheckoutLoading] = useState(false)
  const [billingNotice, setBillingNotice] = useState<string | null>(null)
  const [billingError, setBillingError] = useState<string | null>(null)
  const loadSeq = useRef(0)
  const bottomRef = useRef<HTMLDivElement>(null)

  const refreshList = useCallback(async () => {
    setConversations(await apiFetch<Conversation[]>('/chat/conversations'))
  }, [])

  const refreshBilling = useCallback(async () => {
    const status = await apiFetch<BillingStatus>('/billing/status')
    setBillingStatus(status)
  }, [])

  useEffect(() => {
    refreshBilling().catch((e) => setBillingError(errMsg(e)))
  }, [refreshBilling])

  useEffect(() => {
    let cancelled = false
    const params = new URLSearchParams(window.location.search)
    const result = params.get('billing')

    if (result) {
      params.delete('billing')
      params.delete('session_id')
      const query = params.toString()
      window.history.replaceState(
        {}, '', window.location.pathname + (query ? '?' + query : '') + window.location.hash
      )
    }

    if (result === 'cancelled') {
      setBillingNotice('No se realizó ningún cambio en tu suscripción.')
    }

    if (result === 'success') {
      setBillingNotice('Checkout completado. Esperando confirmación de Stripe…')
      void (async () => {
        for (let attempt = 0; attempt < 12; attempt++) {
          if (cancelled) return
          try {
            const status = await apiFetch<BillingStatus>('/billing/status')
            if (cancelled) return
            setBillingStatus(status)
            if (status.active) {
              setBillingNotice('¡NexDesk Pro está activo para tu organización!')
              return
            }
          } catch {
            // El webhook puede estar todavía procesándose.
          }
          await new Promise((resolve) => setTimeout(resolve, 1500))
        }
        if (!cancelled) {
          setBillingNotice('Stripe aún no confirma la suscripción. Actualiza el estado en unos segundos.')
        }
      })()
    }

    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    refreshList()
      .catch((e) => setError(errMsg(e)))
      .finally(() => setLoadingList(false))
  }, [refreshList])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, sending])

  async function openConversation(id: string) {
    const seq = ++loadSeq.current
    setActiveId(id)
    setMessages([])
    setError(null)
    setLoadingMessages(true)
    try {
      const rows = await apiFetch<StoredMessage[]>(`/chat/conversations/${id}/messages?limit=100`)
      if (seq === loadSeq.current) setMessages(toUi(rows))
    } catch (e) {
      if (seq === loadSeq.current) setError(errMsg(e))
    } finally {
      if (seq === loadSeq.current) setLoadingMessages(false)
    }
  }

  function newChat() {
    loadSeq.current++
    setActiveId(null)
    setMessages([])
    setError(null)
    setLoadingMessages(false)
  }

  async function removeConversation(id: string) {
    if (!window.confirm('¿Borrar esta conversación? No se puede deshacer.')) return
    try {
      await apiFetch<null>(`/chat/conversations/${id}`, { method: 'DELETE' })
      setConversations((list) => list.filter((c) => c.id !== id))
      if (activeId === id) newChat()
    } catch (e) {
      setError(errMsg(e))
    }
  }

  async function startCheckout() {
    setCheckoutLoading(true)
    setBillingError(null)
    setBillingNotice(null)
    try {
      const result = await apiFetch<{ url: string }>('/billing/checkout', {
        method: 'POST',
      })
      window.location.assign(result.url)
    } catch (e) {
      setBillingError(errMsg(e))
      setCheckoutLoading(false)
    }
  }

  function addAssistant(result: ChatTurnResult) {
    setMessages((prev) => [
      ...prev,
      {
        key: `a-${Date.now()}`,
        role: 'assistant',
        content: result.reply,
        toolsUsed: result.toolsUsed,
        failed: result.failed,
      },
    ])
  }

  async function onSend(e: FormEvent) {
    e.preventDefault()
    await send(input.trim())
  }

  async function send(text: string) {
    if (!text || sending) return

    const userKey = `u-${Date.now()}`
    setSending(true)
    setError(null)
    setInput('')
    setMessages((prev) => [...prev, { key: userKey, role: 'user', content: text }])

    try {
      let id = activeId
      if (!id) {
        const conv = await apiFetch<Conversation>('/chat/conversations', {
          method: 'POST',
          body: JSON.stringify({ title: text.slice(0, 60) }),
        })
        id = conv.id
        loadSeq.current++
        setActiveId(id)
      }
      try {
        addAssistant(
          await apiFetch<ChatTurnResult>(`/chat/conversations/${id}/messages`, {
            method: 'POST',
            body: JSON.stringify({ message: text }),
          }),
        )
      } catch (err) {
        // Un turno fallido responde 502, pero trae la respuesta parcial y lo que sí se ejecutó.
        if (err instanceof ApiError && isTurnResult(err.body)) addAssistant(err.body)
        else throw err
      }
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.key !== userKey))
      setInput(text)
      setError(errMsg(err))
    } finally {
      setSending(false)
      refreshList().catch(() => {})
    }
  }

  const active = conversations.find((c) => c.id === activeId)
  const showEmpty = !loadingMessages && !sending && messages.length === 0

  return (
    <div className="flex h-screen bg-page text-ink">
      <aside className="flex w-60 shrink-0 flex-col bg-[linear-gradient(145deg,#172033_0%,#0f172a_58%,#111827_100%)] text-night-text md:w-72">
        <div className="p-5">
          <div className="text-xl font-black text-white">NexDesk</div>
          <div className="text-xs text-night-text/70">Mesa de ayuda con IA</div>
        </div>
        <button
          onClick={newChat}
          className="mx-4 mb-4 flex h-11 items-center justify-center gap-2 rounded-full bg-brand text-[15px] font-bold text-white transition-colors duration-200 hover:bg-brand-strong"
        >
          <MessageSquarePlus className="size-4" /> Nueva conversación
        </button>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3">
          {loadingList && <Loader2 className="mx-auto mt-4 size-4 animate-spin text-night-text/70" />}
          {!loadingList && conversations.length === 0 && (
            <p className="px-3 py-1 text-xs text-night-text/70">Aún no tienes conversaciones</p>
          )}
          {conversations.map((c) => (
            <div
              key={c.id}
              className={`flex items-center rounded-2xl transition-colors duration-200 hover:bg-white/10 ${
                c.id === activeId ? 'bg-white/10 text-white' : ''
              }`}
            >
              <button
                onClick={() => openConversation(c.id)}
                className="min-w-0 flex-1 truncate px-3 py-2 text-left text-sm"
              >
                {c.title}
              </button>
              <button
                onClick={() => void removeConversation(c.id)}
                aria-label="Borrar conversación"
                className="mr-2 rounded-full p-1.5 text-night-text/60 transition-colors duration-200 hover:text-white"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          ))}
        </nav>
        <div className="border-t border-white/10 p-4 text-sm">
          <div className="truncate font-bold text-white">{profile.fullName}</div>
          <div className="mt-1 truncate text-xs text-night-text/70">{profile.email}</div>
          <button
            onClick={onOpenAccount}
            className="mt-3 flex items-center gap-2 text-xs font-medium text-night-text transition-colors duration-200 hover:text-white"
          >
            <User className="size-3" /> Mi perfil
          </button>
          <button
            onClick={onOpenDashboard}
            className="mt-3 flex items-center gap-2 text-xs font-medium text-night-text transition-colors duration-200 hover:text-white"
          >
            <LayoutDashboard className="size-3" /> Panel
          </button>
          <button
            onClick={onOpenTickets}
            className="mt-3 flex items-center gap-2 text-xs font-medium text-night-text transition-colors duration-200 hover:text-white"
          >
            <ClipboardList className="size-3" /> Tickets
          </button>
          {profile.role === 'admin' && (
            <button
              onClick={onOpenMembers}
              className="mt-3 flex items-center gap-2 text-xs font-medium text-night-text transition-colors duration-200 hover:text-white"
            >
              <Users className="size-3" /> Miembros
            </button>
          )}
          <button
            onClick={() => supabase.auth.signOut()}
            className="mt-3 flex items-center gap-2 text-xs font-medium text-night-text transition-colors duration-200 hover:text-white"
          >
            <LogOut className="size-3" /> Cerrar sesión
          </button>
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-line bg-white px-6 py-4">
          <h1 className="truncate text-lg font-black">{active?.title ?? 'Nueva conversación'}</h1>
          <div className="flex shrink-0 items-center gap-3">
            {profile.role === 'admin' && (
              billingStatus?.active ? (
                <span className="rounded-full bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">
                  Plan Pro activo
                </span>
              ) : (
                <button
                  onClick={() => void startCheckout()}
                  disabled={checkoutLoading}
                  className="inline-flex items-center gap-2 rounded-full bg-brand px-4 py-2 text-xs font-bold text-white transition hover:bg-brand-strong disabled:opacity-50"
                >
                  {checkoutLoading ? <Loader2 className="size-4 animate-spin" /> : <CreditCard className="size-4" />}
                  {checkoutLoading ? 'Procesando…' : 'Contratar Pro · $199/mes'}
                </button>
              )
            )}
            <span className="rounded-full bg-brand-soft px-3 py-2 text-xs font-extrabold text-brand-strong">
              {ROLE_LABEL[profile.role]}
            </span>
          </div>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {loadingMessages && <Loader2 className="mx-auto size-5 animate-spin text-slate-400" />}

          {billingNotice && (
            <div className="rounded-card border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
              {billingNotice}
            </div>
          )}

          {billingError && (
            <div className="rounded-card border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {billingError}
            </div>
          )}

          {showEmpty && (
            <div className="mx-auto mt-16 max-w-xl text-center">
              <h2 className="text-3xl font-black leading-tight">¿En qué te ayudo hoy?</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-slate-500">
                El asistente puede consultar tu cuenta y tus tickets. Prueba con una de estas preguntas:
              </p>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {SUGGESTIONS[profile.role].map((s) => (
                  <button
                    key={s}
                    onClick={() => void send(s)}
                    className="rounded-card border border-line bg-white p-4 text-left text-sm font-medium shadow-card transition duration-200 hover:-translate-y-0.5"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => (
            <div key={m.key} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className="max-w-[75%]">
                <div
                  className={`${m.role === 'user' ? 'whitespace-pre-wrap ' : ''}rounded-card px-4 py-3 text-[15px] leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-brand text-white'
                      : m.failed
                        ? 'border border-red-200 bg-red-50 text-red-900'
                        : 'border border-line bg-white shadow-card'
                  }`}
                >
                  {m.failed && <div className="mb-1 text-xs font-extrabold">Respuesta incompleta</div>}
                  {m.role === 'assistant' ? <MessageText text={m.content} onOpenTicket={onOpenTicketNumber} /> : m.content}
                </div>
                {m.toolsUsed && m.toolsUsed.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {m.toolsUsed.map((t, i) => (
                      <span
                        key={i}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          t.status === 'ok' ? 'bg-ok-soft text-ok' : 'bg-red-50 text-red-700'
                        }`}
                      >
                        <Wrench className="size-3" />
                        {t.name}
                        {t.status === 'error' && ' (error)'}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {sending && (
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Loader2 className="size-4 animate-spin" /> Pensando…
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {error && (
          <div className="mx-6 mb-2 rounded-card bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>
        )}

        <form onSubmit={onSend} className="flex gap-3 border-t border-line bg-white p-4">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={10000}
            disabled={sending}
            placeholder="Escribe tu mensaje…"
            className="h-12 flex-1 rounded-full border border-line px-5 text-[15px] outline-none transition-colors duration-200 focus:border-brand disabled:bg-slate-50"
          />
          <button
            type="submit"
            disabled={sending || input.trim() === ''}
            className="flex h-12 items-center gap-2 rounded-full bg-brand px-6 text-[15px] font-bold text-white transition-colors duration-200 hover:bg-brand-strong disabled:opacity-50"
          >
            <Send className="size-4" /> Enviar
          </button>
        </form>
      </main>
    </div>
  )
}
