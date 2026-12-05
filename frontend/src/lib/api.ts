import { supabase } from './supabase'

const API_URL: string = import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? 'http://localhost:3000' : '')
if (!API_URL) throw new Error('Falta VITE_API_URL en la compilación de producción')

export class ApiError extends Error {
  status: number
  /** Cuerpo JSON de la respuesta de error, si lo hubo (el chat devuelve datos útiles en un 502). */
  body: unknown
  constructor(status: number, message: string, body: unknown = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.body = body
  }
}

/** Llama al backend con el access_token de la sesión de Supabase. Solo devuelve datos reales o lanza ApiError. */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new ApiError(401, 'No hay sesión activa')

  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
        Authorization: `Bearer ${token}`,
      },
    })
  } catch {
    throw new ApiError(0, 'No se pudo conectar con el servidor. ¿Está encendido el backend?')
  }

  const body = await res.json().catch(() => null)
  if (!res.ok) {
    const message = (body && typeof body.error === 'string' && body.error) || `Error ${res.status}`
    throw new ApiError(res.status, message, body)
  }
  return body as T
}
