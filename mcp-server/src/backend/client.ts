import { env } from "../config/env.js";
import type { InternalIdentity } from "../server/auth.js";

/** Error del backend con su código HTTP, para traducirlo a un mensaje claro de herramienta. */
export class BackendError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

interface CallOptions {
  query?: Record<string, string | number | undefined>;
  body?: unknown;
}

interface Issue {
  path?: unknown[];
  message?: string;
}

function backendMessage(data: unknown, status: number): string {
  if (data && typeof data === "object") {
    const d = data as { error?: unknown; details?: unknown };
    const base = typeof d.error === "string" ? d.error : `Error ${status}`;
    if (Array.isArray(d.details)) {
      const issues = (d.details as Issue[])
        .slice(0, 3)
        .map((i) => `${Array.isArray(i.path) ? i.path.join(".") : ""}: ${i.message ?? "inválido"}`)
        .join("; ");
      return issues ? `${base} (${issues})` : base;
    }
    return base;
  }
  return `Error ${status}`;
}

/** Llama a un endpoint interno del backend reenviando el token interno. La identidad nunca va en el cuerpo. */
export async function callBackend<T>(
  identity: InternalIdentity,
  method: "GET" | "POST",
  path: string,
  options: CallOptions = {},
): Promise<T> {
  const url = new URL(path, env.BACKEND_URL);
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }
  const headers: Record<string, string> = {
    Authorization: `Bearer ${identity.token}`,
    Accept: "application/json",
  };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";

  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    console.error("No se pudo contactar al backend:", (err as Error).message);
    throw new BackendError(503, "Backend no disponible");
  }

  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) throw new BackendError(res.status, backendMessage(data, res.status));
  return data as T;
}
