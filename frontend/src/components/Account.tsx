import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { apiFetch, ApiError } from '../lib/api'
import type { Organization, Profile, Role } from '../types'

const ROLE_LABEL: Record<Role, string> = { admin: 'Administrador', technician: 'Técnico', employee: 'Empleado' }

function errMsg(e: unknown): string {
  return e instanceof ApiError ? e.message : 'Error inesperado'
}

export default function Account({
  profile,
  onBack,
  onNameSaved,
}: {
  profile: Profile
  onBack: () => void
  onNameSaved: (fullName: string) => void
}) {
  const [org, setOrg] = useState<Organization | null>(null)
  const [fullName, setFullName] = useState(profile.fullName)
  const [nameBusy, setNameBusy] = useState(false)
  const [nameMsg, setNameMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [passBusy, setPassBusy] = useState(false)
  const [passMsg, setPassMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    apiFetch<Organization>('/organization')
      .then(setOrg)
      .catch(() => {})
  }, [])

  async function saveName(e: FormEvent) {
    e.preventDefault()
    setNameBusy(true)
    setNameMsg(null)
    try {
      await apiFetch('/me', { method: 'PATCH', body: JSON.stringify({ fullName }) })
      onNameSaved(fullName.trim())
      setNameMsg({ ok: true, text: 'Nombre actualizado' })
    } catch (err) {
      setNameMsg({ ok: false, text: errMsg(err) })
    } finally {
      setNameBusy(false)
    }
  }

  async function savePassword(e: FormEvent) {
    e.preventDefault()
    setPassMsg(null)
    if (password.length < 8) return setPassMsg({ ok: false, text: 'La contraseña debe tener al menos 8 caracteres' })
    if (password !== confirm) return setPassMsg({ ok: false, text: 'Las contraseñas no coinciden' })
    setPassBusy(true)
    const { error } = await supabase.auth.updateUser({ password })
    setPassBusy(false)
    if (error) return setPassMsg({ ok: false, text: error.message })
    setPassword('')
    setConfirm('')
    setPassMsg({ ok: true, text: 'Contraseña actualizada' })
  }

  const input =
    'mt-1.5 h-11 w-full rounded-full border border-line bg-white px-4 text-[15px] outline-none transition-colors duration-200 focus:border-brand'
  const button =
    'flex h-11 items-center justify-center gap-2 rounded-full bg-action px-5 text-[15px] font-semibold text-white transition-colors duration-200 hover:bg-action-hover disabled:opacity-60'
  const msg = (m: { ok: boolean; text: string } | null) =>
    m && <p className={`text-sm ${m.ok ? 'text-emerald-600' : 'text-red-600'}`}>{m.text}</p>

  return (
    <div className="p-4 text-ink md:p-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <button onClick={onBack} className="hidden items-center gap-2 text-sm text-slate-600 hover:text-slate-900">
          <ArrowLeft className="size-4" /> Volver al chat
        </button>

        <div className="rounded-panel border border-line bg-white p-6 shadow-card">
          <h1 className="text-2xl font-semibold">Mi perfil</h1>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-slate-500">Rol</dt>
              <dd className="font-semibold">{ROLE_LABEL[profile.role]}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Organización</dt>
              <dd className="font-semibold">{org?.name ?? '…'}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Plan</dt>
              <dd className="font-semibold">{org ? (org.plan === 'pro' ? 'Pro' : 'Free') : '…'}</dd>
            </div>
          </dl>
        </div>

        <form onSubmit={saveName} className="space-y-4 rounded-panel border border-line bg-white p-6 shadow-card">
          <h2 className="text-lg font-semibold">Datos personales</h2>
          <label className="block text-sm font-medium">
            Nombre
            <input required minLength={2} maxLength={100} value={fullName} onChange={(e) => setFullName(e.target.value)} className={input} />
          </label>
          <label className="block text-sm font-medium">
            Correo
            <input value={profile.email} disabled className={`${input} bg-page text-slate-500`} />
          </label>
          {msg(nameMsg)}
          <button type="submit" disabled={nameBusy || fullName.trim() === profile.fullName} className={button}>
            {nameBusy && <Loader2 className="size-4 animate-spin" />}
            Guardar
          </button>
        </form>

        <form onSubmit={savePassword} className="space-y-4 rounded-panel border border-line bg-white p-6 shadow-card">
          <h2 className="text-lg font-semibold">Cambiar contraseña</h2>
          <label className="block text-sm font-medium">
            Nueva contraseña
            <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
          </label>
          <label className="block text-sm font-medium">
            Confirmar contraseña
            <input type="password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} className={input} />
          </label>
          {msg(passMsg)}
          <button type="submit" disabled={passBusy} className={button}>
            {passBusy && <Loader2 className="size-4 animate-spin" />}
            Actualizar contraseña
          </button>
        </form>
      </div>
    </div>
  )
}
