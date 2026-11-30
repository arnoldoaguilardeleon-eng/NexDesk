/**
 * Contrato neutral entre el chat y los proveedores de IA (Gemini, Mistral, uno falso para pruebas).
 * El chat solo conoce estos tipos; cada adaptador traduce a y desde el formato de su proveedor.
 */

/** Herramienta que el modelo puede pedir, con su esquema de entrada en JSON Schema (como lo da MCP). */
export interface ToolSpec {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

/** Herramienta que el modelo PROPONE ejecutar. El backend decide si se ejecuta. */
export interface ToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

/** Mensaje del historial en formato neutral. */
export type ChatMessage =
  | { role: "user"; content: string }
  | {
      role: "assistant";
      content: string;
      toolCalls?: ToolCall[];
      /** Turno crudo del proveedor (firmas de pensamiento incluidas). Solo lo interpreta su adaptador. */
      provider?: string;
      providerData?: unknown;
    }
  | { role: "tool"; content: string; toolCallId: string; toolName: string; toolStatus: "ok" | "error" };

export interface GenerateInput {
  /** Instrucciones del sistema (rol de NexDesk, reglas de seguridad). */
  system: string;
  /** Historial en orden cronológico; el último mensaje es siempre "user" o "tool", nunca "assistant". */
  history: ChatMessage[];
  tools: ToolSpec[];
  signal?: AbortSignal;
}

/** Un turno devuelto por el modelo: texto, herramientas propuestas, o ambos. */
export interface ModelTurn {
  text: string;
  toolCalls: ToolCall[];
  provider: string;
  providerData?: unknown;
  usage?: { inputTokens?: number; outputTokens?: number };
}

export interface AiProvider {
  readonly name: string;
  generate(input: GenerateInput): Promise<ModelTurn>;
}

export type AiErrorKind =
  | "rate_limit" // 429: cuota agotada (RPM/RPD)
  | "unavailable" // 5xx, timeout o red caída
  | "auth" // 401/403: clave inválida o sin permiso
  | "bad_request" // 400: petición mal formada para el proveedor
  | "invalid_response"; // respuesta vacía, bloqueada o con formato inesperado

/** Error de proveedor ya clasificado, para que el chat responda con un mensaje claro sin filtrar detalles. */
export class AiProviderError extends Error {
  constructor(
    readonly kind: AiErrorKind,
    message: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "AiProviderError";
  }
}
