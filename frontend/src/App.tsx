import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Loader2, LogOut } from 'lucide-react'
import { supabase } from './lib/supabase'
import { apiFetch, ApiError } from './lib/api'
import type { Profile } from './types'
import Login from './components/Login'
import Chat from './components/Chat'

function Spinner() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-page">
      <Loader2 className="size-6 animate-spin text-slate-500" />
    </div>
  )
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [checking, setChecking] = useState(true)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [profileError, setProfileError] = useState<string | null>(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setChecking(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  const authUserId = session?.user.id
  useEffect(() => {
    if (!authUserId) {
      setProfile(null)
      setProfileError(null)
      return
    }
    let cancelled = false
    setProfileError(null)
    apiFetch<Profile>('/me')
      .then((p) => {
        if (!cancelled) setProfile(p)
      })
      .catch((e) => {
        if (!cancelled) setProfileError(e instanceof ApiError ? e.message : 'Error inesperado')
      })
    return () => {
      cancelled = true
    }
  }, [authUserId])

  if (checking) return <Spinner />
  if (!session) return <Login />

  if (profileError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-page p-4">
        <div className="bg-white rounded-panel border border-line shadow-card p-6 max-w-sm">
          <p className="text-red-600">{profileError}</p>
          <button
            onClick={() => supabase.auth.signOut()}
            className="mt-4 inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900"
          >
            <LogOut className="size-4" /> Cerrar sesión
          </button>
        </div>
      </div>
    )
  }
  if (!profile) return <Spinner />

  return <Chat profile={profile} />
}
