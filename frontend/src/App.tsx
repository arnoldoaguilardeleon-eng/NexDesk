import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Loader2, LogOut } from 'lucide-react'
import { supabase } from './lib/supabase'
import { apiFetch, ApiError } from './lib/api'
import type { Profile } from './types'
import Login from './components/Login'
import Chat from './components/Chat'
import Onboarding from './components/Onboarding'
import Members from './components/Members'
import Tickets from './components/Tickets'
import Dashboard from './components/Dashboard'
import Board from './components/Board'
import Account from './components/Account'
import Shell from './components/Shell'
import type { View } from './components/Shell'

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
  const [needsOnboarding, setNeedsOnboarding] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [view, setView] = useState<View>('chat')
  const [focusTicketId, setFocusTicketId] = useState<string | null>(null)
  const [focusTicketNumber, setFocusTicketNumber] = useState<number | null>(null)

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
      setNeedsOnboarding(false)
      return
    }
    let cancelled = false
    setProfileError(null)
    setNeedsOnboarding(false)
    apiFetch<Profile>('/me')
      .then((p) => {
        if (!cancelled) setProfile(p)
      })
      .catch((e) => {
        if (cancelled) return
        // 403 en /me = cuenta sin organización: toca el segundo paso del registro.
        if (e instanceof ApiError && e.status === 403) setNeedsOnboarding(true)
        else setProfileError(e instanceof ApiError ? e.message : 'Error inesperado')
      })
    return () => {
      cancelled = true
    }
  }, [authUserId, reloadKey])

  if (checking) return <Spinner />
  if (!session) return <Login />
  if (needsOnboarding) return <Onboarding onDone={() => setReloadKey((k) => k + 1)} />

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

  function navigate(v: View) {
    if (v === 'tickets') {
      setFocusTicketId(null)
      setFocusTicketNumber(null)
    }
    setView(v === 'members' && profile?.role !== 'admin' ? 'chat' : v)
  }
  const back = () => setView('chat')

  let page
  if (view === 'members' && profile.role === 'admin') page = <Members onBack={back} />
  else if (view === 'tickets')
    page = (
      <Tickets
        key={`${focusTicketId ?? ''}-${focusTicketNumber ?? ''}`}
        profile={profile}
        initialId={focusTicketId}
        initialNumber={focusTicketNumber}
        onBack={back}
        onOpenBoard={() => setView('board')}
      />
    )
  else if (view === 'board')
    page = (
      <Board
        profile={profile}
        onBack={back}
        onOpenList={() => navigate('tickets')}
        onOpenTicket={(id) => {
          setFocusTicketId(id)
          setFocusTicketNumber(null)
          setView('tickets')
        }}
      />
    )
  else if (view === 'account')
    page = (
      <Account
        profile={profile}
        onBack={back}
        onNameSaved={(fullName) => setProfile((p) => (p ? { ...p, fullName } : p))}
      />
    )
  else if (view === 'dashboard') page = <Dashboard profile={profile} onBack={back} />
  else
    page = (
      <Chat
        profile={profile}
        onOpenTicketNumber={(n) => {
          setFocusTicketId(null)
          setFocusTicketNumber(n)
          setView('tickets')
        }}
      />
    )

  return (
    <Shell profile={profile} view={view === 'members' && profile.role !== 'admin' ? 'chat' : view} onNavigate={navigate}>
      {page}
    </Shell>
  )
}
