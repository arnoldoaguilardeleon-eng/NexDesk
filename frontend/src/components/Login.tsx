import { useState } from 'react'
import type { FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { supabase } from '../lib/supabase'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [signup, setSignup] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setNotice(null)
    if (signup) {
      const { data, error } = await supabase.auth.signUp({ email, password })
      if (error) setError(error.message)
      else if (!data.session) {
        setNotice('Te enviamos un correo de confirmación. Confírmalo y luego inicia sesión.')
        setSignup(false)
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) setError('Correo o contraseña incorrectos')
    }
    setLoading(false)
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
          <span className="inline-block rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-strong">
            MESA DE AYUDA
          </span>
          <h1 className="mt-3 text-4xl font-semibold leading-tight text-ink">NexDesk</h1>
          <p className="mt-1 text-[15px] leading-relaxed text-slate-500">
            {signup
              ? 'Crea tu cuenta y tu organización en el plan Free.'
              : 'Inicia sesión para hablar con el asistente y consultar tus tickets.'}
          </p>
        </div>
        <label className="block text-sm font-medium text-ink">
          Correo
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={input}
          />
        </label>
        <label className="block text-sm font-medium text-ink">
          Contraseña
          <input
            type="password"
            required
            minLength={signup ? 8 : undefined}
            autoComplete={signup ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={input}
          />
        </label>
        {error && <p className="text-sm text-red-600">{error}</p>}
        {notice && <p className="text-sm text-emerald-700">{notice}</p>}
        <button
          type="submit"
          disabled={loading}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-action px-5 text-[15px] font-semibold text-white transition-colors duration-200 hover:bg-action-hover disabled:opacity-60"
        >
          {loading && <Loader2 className="size-4 animate-spin" />}
          {signup ? 'Crear cuenta' : 'Entrar'}
        </button>
        <button
          type="button"
          onClick={() => {
            setSignup(!signup)
            setError(null)
            setNotice(null)
          }}
          className="w-full text-center text-sm text-slate-500 hover:text-slate-900"
        >
          {signup ? '¿Ya tienes cuenta? Inicia sesión' : '¿No tienes cuenta? Regístrate'}
        </button>
      </form>
    </div>
  )
}
