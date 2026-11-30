import { AiProviderError } from "./types.js";
import type { AiProvider, ChatMessage, ToolCall, ToolSpec } from "./types.js";

export interface ToolResult {
  text: string;
  isError: boolean;
}

export interface LoopInput {
  provider: AiProvider;
  system: string;
  /** Historial previo MÁS el mensaje nuevo del usuario. No puede terminar en "assistant". */
  history: ChatMessage[];
  /** Solo las herramientas permitidas: el modelo no puede ejecutar nada que no esté en esta lista. */
  tools: ToolSpec[];
  executeTool: (name: string, args: Record<string, unknown>) => Promise<ToolResult>;
  /** Máximo de llamadas al modelo por mensaje del usuario. Cada una consume cuota real. */
  maxIterations?: number;
  /** Tiempo máximo de cada llamada al modelo. */
  timeoutMs?: number;
  maxCallsPerTurn?: number;
  maxToolResultChars?: number;
  log?: (message: string, ...details: unknown[]) => void;
}

export interface ToolUse {
  name: string;
  status: "ok" | "error";
}

export interface LoopOutput {
  /** Mensajes nuevos de este turno (assistant y tool), en orden. No incluye el mensaje del usuario. */
  messages: ChatMessage[];
  reply: string;
  /** true si se cortó por el límite de iteraciones. */
  truncated: boolean;
  iterations: number;
  toolsUsed: ToolUse[];
}

/**
 * Error del bucle. `partial` trae lo que sí ocurrió antes del fallo (vacío si no se ejecutó ninguna
 * herramienta) y termina siempre en un mensaje del asistente, para que el historial siga siendo válido.
 */
export class ChatLoopError extends Error {
  constructor(
    readonly original: unknown,
    readonly partial: ChatMessage[],
    readonly toolsUsed: ToolUse[],
  ) {
    super(original instanceof Error ? original.message : "Error en el chat");
    this.name = "ChatLoopError";
  }
}

const LIMIT_REPLY =
  "No pude completar la solicitud dentro del número de pasos permitido. Revisa si la acción se realizó o inténtalo de nuevo con una petición más concreta.";

/**
 * Bucle de Function Calling: el modelo PROPONE herramientas y este código las valida y ejecuta.
 * No conoce bases de datos ni MCP: recibe `executeTool` desde fuera.
 */
export async function runModelLoop(input: LoopInput): Promise<LoopOutput> {
  const maxIterations = input.maxIterations ?? 4;
  const timeoutMs = input.timeoutMs ?? 30_000;
  const maxCallsPerTurn = input.maxCallsPerTurn ?? 3;
  const maxChars = input.maxToolResultChars ?? 8000;
  const log = input.log ?? ((m: string, ...d: unknown[]) => console.error(m, ...d));

  const last = input.history[input.history.length - 1];
  if (!last || last.role === "assistant") {
    throw new Error("El historial debe terminar en un mensaje de usuario o de herramienta");
  }

  const allowed = new Set(input.tools.map((t) => t.name));
  const history: ChatMessage[] = [...input.history];
  const messages: ChatMessage[] = [];
  const toolsUsed: ToolUse[] = [];
  const push = (m: ChatMessage) => {
    history.push(m);
    messages.push(m);
  };
  const clip = (text: string) => (text.length > maxChars ? `${text.slice(0, maxChars)}\n[Resultado truncado]` : text);

  async function runOne(call: ToolCall, index: number): Promise<ToolResult> {
    const name = String(call.name).slice(0, 60);
    if (index >= maxCallsPerTurn) {
      return { isError: true, text: "Se ignoró esta llamada: demasiadas herramientas en un solo paso." };
    }
    if (!allowed.has(call.name)) {
      return { isError: true, text: `La herramienta "${name}" no existe o no está permitida.` };
    }
    if (typeof call.args !== "object" || call.args === null || Array.isArray(call.args)) {
      return { isError: true, text: "Los argumentos de la herramienta no son válidos." };
    }
    try {
      return await input.executeTool(call.name, call.args);
    } catch (err) {
      log(`[chat] la herramienta ${name} falló:`, err instanceof Error ? err.message : err);
      return { isError: true, text: "La herramienta no está disponible por ahora." };
    }
  }

  try {
    for (let i = 1; i <= maxIterations; i++) {
      const turn = await input.provider.generate({
        system: input.system,
        history: [...history], // copia: el proveedor no puede alterar nuestro historial
        tools: input.tools,
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (turn.toolCalls.length === 0) {
        if (turn.text.trim() === "") throw new AiProviderError("invalid_response", "El modelo devolvió una respuesta vacía");
        push({ role: "assistant", content: turn.text, provider: turn.provider, providerData: turn.providerData });
        return { messages, reply: turn.text, truncated: false, iterations: i, toolsUsed };
      }

      push({
        role: "assistant",
        content: turn.text,
        toolCalls: turn.toolCalls,
        provider: turn.provider,
        providerData: turn.providerData,
      });
      for (const [index, call] of turn.toolCalls.entries()) {
        const result = await runOne(call, index);
        toolsUsed.push({ name: call.name, status: result.isError ? "error" : "ok" });
        push({
          role: "tool",
          content: clip(result.text),
          toolCallId: call.id,
          toolName: call.name,
          toolStatus: result.isError ? "error" : "ok",
        });
      }
    }

    push({ role: "assistant", content: LIMIT_REPLY });
    return { messages, reply: LIMIT_REPLY, truncated: true, iterations: maxIterations, toolsUsed };
  } catch (err) {
    let partial: ChatMessage[] = [];
    if (messages.length > 0) {
      const resumen = toolsUsed.map((t) => `${t.name} (${t.status === "ok" ? "correcta" : "con error"})`).join(", ");
      partial = [
        ...messages,
        {
          role: "assistant",
          content: `No pude terminar de responder por un error del servicio de IA. Acciones realizadas antes del error: ${resumen}.`,
        },
      ];
    }
    throw new ChatLoopError(err, partial, toolsUsed);
  }
}
