import { useState } from 'react'
import type { FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { apiFetch, ApiError } from '../lib/api'

/** Segundo paso del registro: la cuenta ya existe en Supabase, falta crear la organización. */
export default function Onboarding({ onDone }: { onDone: () => void }) {
  const [fullName, setFullName] = useState('')
  const [organizationName, setOrganizationName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      await apiFetch('/register', { method: 'POST', body: JSON.stringify({ fullName, organizationName }) })
      onDone()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error inesperado')
      setLoading(false)
    }
  }

  const input =
    'mt-1.5 h-12 w-full rounded-full border border-line bg-white px-5 text-[15px] outline-none transition-colors duration-200 focus:border-brand'

  return (
    <div className="min-h-screen flex items-center justify-center bg-page p-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md space-y-5 rounded-panel border border-line bg-white p-8 shadow-card"
      >
        <div>
          <h1 className="text-3xl font-semibold leading-tight text-ink">Crea tu organización</h1>
          <p className="mt-1 text-[15px] leading-relaxed text-slate-500">
            Serás el administrador y empezarás con el plan Free.
          </p>
        </div>
        <label className="block text-sm font-medium text-ink">
          Tu nombre
          <input
            required
            minLength={2}
            maxLength={100}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className={input}
          />
        </label>
        <label className="block text-sm font-medium text-ink">
          Nombre de la organización
          <input
            required
            minLength={2}
            maxLength={100}
            value={organizationName}
            onChange={(e) => setOrganizationName(e.target.value)}
            className={input}
          />
        </label>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-action px-5 text-[15px] font-semibold text-white transition-colors duration-200 hover:bg-action-hover disabled:opacity-60"
        >
          {loading && <Loader2 className="size-4 animate-spin" />}
          Crear organización
        </button>
        <button
          type="button"
          onClick={() => supabase.auth.signOut()}
          className="w-full text-center text-sm text-slate-500 hover:text-slate-900"
        >
          Cancelar y cerrar sesión
        </button>
      </form>
    </div>
  )
}
