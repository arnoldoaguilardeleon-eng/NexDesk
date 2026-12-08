import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, Loader2, Trash2 } from 'lucide-react'
import { apiFetch, ApiError } from '../lib/api'
import type { Role } from '../types'

interface Member {
  id: string
  fullName: string
  email: string
  role: Role
}

interface MembersResponse {
  plan: 'free' | 'pro'
  limit: number
  members: Member[]
}

const ROLE_LABEL: Record<Role, string> = {
  admin: 'Administrador',
  technician: 'Técnico',
  employee: 'Empleado',
}

function errMsg(e: unknown): string {
  return e instanceof ApiError ? e.message : 'Error inesperado'
}

export default function Members({ onBack }: { onBack: () => void }) {
  const [data, setData] = useState<MembersResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<'employee' | 'technician'>('employee')

  const load = useCallback(async () => {
    setData(await apiFetch<MembersResponse>('/members'))
  }, [])

  useEffect(() => {
    load()
      .catch((e) => setError(errMsg(e)))
      .finally(() => setLoading(false))
  }, [load])

  async function onAdd(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await apiFetch('/members', { method: 'POST', body: JSON.stringify({ fullName, email, password, role }) })
      setFullName('')
      setEmail('')
      setPassword('')
      await load()
    } catch (err) {
      setError(errMsg(err))
    } finally {
      setSaving(false)
    }
  }

  async function onRemove(m: Member) {
    if (!window.confirm(`¿Quitar a ${m.fullName} de la organización?`)) return
    setError(null)
    try {
      await apiFetch<null>(`/members/${m.id}`, { method: 'DELETE' })
      await load()
    } catch (err) {
      setError(errMsg(err))
    }
  }

  const input =
    'mt-1.5 h-11 w-full rounded-full border border-line bg-white px-4 text-[15px] outline-none transition-colors duration-200 focus:border-brand'

  return (
    <div className="min-h-screen bg-page p-4 text-ink">
      <div className="mx-auto max-w-2xl space-y-6">
        <button onClick={onBack} className="flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900">
          <ArrowLeft className="size-4" /> Volver al chat
        </button>

        <div className="rounded-panel border border-line bg-white p-6 shadow-card">
          <h1 className="text-2xl font-black">Miembros de la organización</h1>
          {data && (
            <p className="mt-1 text-sm text-slate-500">
              Plan {data.plan === 'pro' ? 'Pro' : 'Free'}: {data.members.length} de {data.limit} usuarios
            </p>
          )}
          {loading && <Loader2 className="mt-4 size-5 animate-spin text-slate-500" />}
          <ul className="mt-4 divide-y divide-line">
            {data?.members.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="truncate font-bold">{m.fullName}</div>
                  <div className="truncate text-xs text-slate-500">
                    {m.email} · {ROLE_LABEL[m.role]}
                  </div>
                </div>
                {m.role !== 'admin' && (
                  <button
                    onClick={() => void onRemove(m)}
                    aria-label={`Quitar a ${m.fullName}`}
                    className="rounded-full p-2 text-slate-500 transition-colors duration-200 hover:text-red-600"
                  >
                    <Trash2 className="size-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>

        <form onSubmit={onAdd} className="space-y-4 rounded-panel border border-line bg-white p-6 shadow-card">
          <h2 className="text-lg font-black">Agregar miembro</h2>
          <label className="block text-sm font-medium">
            Nombre
            <input required minLength={2} maxLength={100} value={fullName} onChange={(e) => setFullName(e.target.value)} className={input} />
          </label>
          <label className="block text-sm font-medium">
            Correo
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
          </label>
          <label className="block text-sm font-medium">
            Contraseña inicial
            <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
          </label>
          <label className="block text-sm font-medium">
            Rol
            <select value={role} onChange={(e) => setRole(e.target.value as 'employee' | 'technician')} className={input}>
              <option value="employee">Empleado</option>
              <option value="technician">Técnico</option>
            </select>
          </label>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={saving}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-brand px-5 text-[15px] font-bold text-white transition-colors duration-200 hover:bg-brand-strong disabled:opacity-60"
          >
            {saving && <Loader2 className="size-4 animate-spin" />}
            Agregar
          </button>
        </form>
      </div>
    </div>
  )
}
