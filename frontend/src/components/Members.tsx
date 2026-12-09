import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, Loader2, Trash2 } from 'lucide-react'
import { apiFetch, ApiError } from '../lib/api'
import type { Organization, Role } from '../types'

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
  const [listError, setListError] = useState<string | null>(null)
  const [orgName, setOrgName] = useState('')
  const [orgSaved, setOrgSaved] = useState('')
  const [orgBusy, setOrgBusy] = useState(false)
  const [orgMsg, setOrgMsg] = useState<{ ok: boolean; text: string } | null>(null)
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

  useEffect(() => {
    apiFetch<Organization>('/organization')
      .then((o) => {
        setOrgName(o.name)
        setOrgSaved(o.name)
      })
      .catch(() => {})
  }, [])

  async function onRenameOrg(e: FormEvent) {
    e.preventDefault()
    setOrgBusy(true)
    setOrgMsg(null)
    try {
      const o = await apiFetch<Organization>('/organization', { method: 'PATCH', body: JSON.stringify({ name: orgName }) })
      setOrgName(o.name)
      setOrgSaved(o.name)
      setOrgMsg({ ok: true, text: 'Nombre actualizado' })
    } catch (err) {
      setOrgMsg({ ok: false, text: errMsg(err) })
    } finally {
      setOrgBusy(false)
    }
  }

  async function onChangeRole(m: Member, newRole: 'employee' | 'technician') {
    setListError(null)
    try {
      await apiFetch(`/members/${m.id}`, { method: 'PATCH', body: JSON.stringify({ role: newRole }) })
      await load()
    } catch (err) {
      setListError(errMsg(err))
      await load().catch(() => {})
    }
  }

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
    setListError(null)
    try {
      await apiFetch<null>(`/members/${m.id}`, { method: 'DELETE' })
      await load()
    } catch (err) {
      setListError(errMsg(err))
    }
  }

  const input =
    'mt-1.5 h-11 w-full rounded-full border border-line bg-white px-4 text-[15px] outline-none transition-colors duration-200 focus:border-brand'

  return (
    <div className="p-4 text-ink md:p-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <button onClick={onBack} className="hidden items-center gap-2 text-sm text-slate-600 hover:text-slate-900">
          <ArrowLeft className="size-4" /> Volver al chat
        </button>

        <form onSubmit={onRenameOrg} className="space-y-4 rounded-panel border border-line bg-white p-6 shadow-card">
          <h2 className="text-lg font-semibold">Organización</h2>
          <label className="block text-sm font-medium">
            Nombre
            <input required minLength={2} maxLength={100} value={orgName} onChange={(e) => setOrgName(e.target.value)} className={input} />
          </label>
          {orgMsg && <p className={`text-sm ${orgMsg.ok ? 'text-emerald-600' : 'text-red-600'}`}>{orgMsg.text}</p>}
          <button
            type="submit"
            disabled={orgBusy || orgName.trim() === orgSaved}
            className="flex h-11 items-center justify-center gap-2 rounded-full bg-action px-5 text-[15px] font-semibold text-white transition-colors duration-200 hover:bg-action-hover disabled:opacity-60"
          >
            {orgBusy && <Loader2 className="size-4 animate-spin" />}
            Guardar
          </button>
        </form>

        <div className="rounded-panel border border-line bg-white p-6 shadow-card">
          <h1 className="text-2xl font-semibold">Miembros de la organización</h1>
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
                  <div className="truncate font-semibold">{m.fullName}</div>
                  <div className="truncate text-xs text-slate-500">
                    {m.email}
                    {m.role === 'admin' && ` · ${ROLE_LABEL.admin}`}
                  </div>
                </div>
                {m.role !== 'admin' && (
                  <select
                    value={m.role}
                    onChange={(e) => void onChangeRole(m, e.target.value as 'employee' | 'technician')}
                    aria-label={`Rol de ${m.fullName}`}
                    className="ml-auto h-9 rounded-full border border-line bg-white px-3 text-sm"
                  >
                    <option value="employee">Empleado</option>
                    <option value="technician">Técnico</option>
                  </select>
                )}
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
          {listError && <p className="mt-3 text-sm text-red-600">{listError}</p>}
        </div>

        <form onSubmit={onAdd} className="space-y-4 rounded-panel border border-line bg-white p-6 shadow-card">
          <h2 className="text-lg font-semibold">Agregar miembro</h2>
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
            <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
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
            className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-action px-5 text-[15px] font-semibold text-white transition-colors duration-200 hover:bg-action-hover disabled:opacity-60"
          >
            {saving && <Loader2 className="size-4 animate-spin" />}
            Agregar
          </button>
        </form>
      </div>
    </div>
  )
}
