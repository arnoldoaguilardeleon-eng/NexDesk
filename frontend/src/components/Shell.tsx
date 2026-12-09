import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ClipboardList, Columns3, LayoutDashboard, LogOut, MessageSquare, Moon, Sun, User, Users } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { apiFetch } from '../lib/api'
import type { Organization, Profile, Role } from '../types'

export type View = 'chat' | 'tickets' | 'board' | 'dashboard' | 'members' | 'account'

const ROLE_LABEL: Record<Role, string> = { admin: 'Administrador', technician: 'Técnico', employee: 'Empleado' }

type Theme = 'light' | 'dark'

function readTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?'
}

export default function Shell({
  profile,
  view,
  onNavigate,
  children,
}: {
  profile: Profile
  view: View
  onNavigate: (v: View) => void
  children: ReactNode
}) {
  const [theme, setTheme] = useState<Theme>(readTheme)
  const [org, setOrg] = useState<Organization | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    apiFetch<Organization>('/organization').then(setOrg).catch(() => setOrg(null))
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  function toggleTheme() {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem('nexdesk-theme', next)
    } catch {
      // Sin almacenamiento (modo privado): el tema dura solo esta visita.
    }
    setTheme(next)
  }

  const tabs: { id: View; label: string; icon: typeof MessageSquare; show: boolean }[] = [
    { id: 'chat', label: 'Asistente', icon: MessageSquare, show: true },
    { id: 'tickets', label: 'Tickets', icon: ClipboardList, show: true },
    { id: 'board', label: 'Tablero', icon: Columns3, show: true },
    { id: 'dashboard', label: 'Panel', icon: LayoutDashboard, show: true },
    { id: 'members', label: 'Miembros', icon: Users, show: profile.role === 'admin' },
  ]

  return (
    <div className="flex h-dvh flex-col bg-page text-ink">
      <header className="shrink-0 border-b border-line bg-white">
        <div className="flex h-14 items-center gap-3 px-4 md:px-6">
          <button onClick={() => onNavigate('chat')} className="flex items-center gap-2.5" aria-label="Ir al asistente">
            <span className="grid size-7 place-items-center rounded-lg bg-action text-white">
              <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 18V6l12 12V6" />
              </svg>
            </span>
            <span className="text-[15px] font-semibold tracking-tight">NexDesk</span>
          </button>

          <span className="text-slate-300" aria-hidden="true">/</span>
          <span className="min-w-0 truncate text-sm font-medium text-slate-600">{org?.name ?? '…'}</span>
          {org && (
            <span className="hidden rounded-full border border-line px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-slate-500 sm:inline">
              {org.plan === 'pro' ? 'Pro' : 'Free'}
            </span>
          )}

          <div className="ml-auto flex items-center gap-1.5">
            <button
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
              title={theme === 'dark' ? 'Tema claro' : 'Tema oscuro'}
              className="grid size-9 place-items-center rounded-full text-slate-500 transition-colors duration-150 hover:bg-page hover:text-ink"
            >
              {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>

            <div ref={menuRef} className="relative">
              <button
                onClick={() => setMenuOpen((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label="Menú de la cuenta"
                className="avatar grid size-8 place-items-center rounded-full text-xs font-semibold text-white"
              >
                {initials(profile.fullName)}
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-11 z-50 w-64 overflow-hidden rounded-card border border-line bg-white shadow-panel"
                >
                  <div className="border-b border-line px-4 py-3">
                    <div className="truncate text-sm font-semibold">{profile.fullName}</div>
                    <div className="truncate text-xs text-slate-500">{profile.email}</div>
                    <span className="mt-2 inline-block rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-medium text-brand">
                      {ROLE_LABEL[profile.role]}
                    </span>
                  </div>
                  <div className="p-1">
                    <button
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false)
                        onNavigate('account')
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-page hover:text-ink"
                    >
                      <User className="size-4" /> Mi perfil
                    </button>
                    <button
                      role="menuitem"
                      onClick={() => supabase.auth.signOut()}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-page hover:text-ink"
                    >
                      <LogOut className="size-4" /> Cerrar sesión
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <nav className="no-scrollbar flex gap-1 overflow-x-auto px-2 md:px-4" aria-label="Secciones">
          {tabs
            .filter((t) => t.show)
            .map((t) => {
              const active = view === t.id
              const Icon = t.icon
              return (
                <button
                  key={t.id}
                  onClick={() => onNavigate(t.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex shrink-0 items-center gap-2 px-3 pb-3 pt-1.5 text-sm transition-colors duration-150 ${
                    active ? 'font-medium text-ink' : 'text-slate-500 hover:text-ink'
                  }`}
                >
                  <span className={`flex items-center gap-2 rounded-md px-2 py-1 ${active ? '' : 'hover:bg-page'}`}>
                    <Icon className="size-4" />
                    {t.label}
                  </span>
                  {active && <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-ink" />}
                </button>
              )
            })}
        </nav>
      </header>

      <main className={`min-h-0 flex-1 ${view === 'chat' ? 'overflow-hidden' : 'overflow-y-auto'}`}>{children}</main>
    </div>
  )
}
