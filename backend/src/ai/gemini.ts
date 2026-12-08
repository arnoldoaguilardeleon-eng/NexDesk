import { GoogleGenAI } from "@google/genai";
import type { Content } from "@google/genai";
import { env } from "../config/env.js";
import { AiProviderError } from "./types.js";
import type { AiProvider, ChatMessage, GenerateInput, ModelTurn, ToolCall } from "./types.js";

function classifyError(error: unknown): AiProviderError {
  const message = error instanceof Error ? error.message : "Error desconocido";
  const status = Number(
    (error as { status?: number; code?: number } | null)?.status ??
    (error as { code?: number } | null)?.code
  );

  if (status === 429 || /rate.?limit|quota|resource.?exhausted/i.test(message)) {
    return new AiProviderError("rate_limit", "Se alcanzó el límite de solicitudes de Gemini.");
  }
  if (status === 401 || status === 403 || /api.?key|unauthorized|permission.?denied/i.test(message)) {
    return new AiProviderError("auth", "La autenticación con Gemini falló.");
  }
  const name = (error as { name?: string } | null)?.name;
  if (status >= 500 || name === "TimeoutError" || name === "AbortError" || /timeout|fetch failed|network/i.test(message)) {
    return new AiProviderError("unavailable", "Gemini no está disponible temporalmente.");
  }
  return new AiProviderError("bad_request", "Gemini no pudo procesar la solicitud.");
}

/** Comprueba que un valor guardado como providerData tiene la forma de un turno de Gemini. */
function isGeminiContent(value: unknown): value is Content {
  return typeof value === "object" && value !== null && Array.isArray((value as { parts?: unknown }).parts);
}

function toGeminiContent(message: ChatMessage): Content {
  if (message.role === "user") {
    return { role: "user", parts: [{ text: message.content }] };
  }

  if (message.role === "assistant") {
    // Si guardamos el turno original de Gemini (con sus firmas de razonamiento), se reenvía tal cual.
    if (message.provider === "gemini" && isGeminiContent(message.providerData) && message.providerData.parts?.length) {
      return { role: "model", parts: message.providerData.parts };
    }

    const parts: NonNullable<Content["parts"]> = [];
    if (message.content) parts.push({ text: message.content });

    for (const call of message.toolCalls ?? []) {
      parts.push({
        functionCall: {
          name: call.name,
          args: call.args,
        },
      });
    }

    return { role: "model", parts };
  }

  return {
    role: "user",
    parts: [{
      functionResponse: {
        name: message.toolName,
        response: {
          result: message.content,
          status: message.toolStatus,
        },
      },
    }],
  };
}

/** Gemini exige que las respuestas de herramientas pedidas en paralelo vayan juntas en un solo turno. */
function buildContents(history: ChatMessage[]): Content[] {
  const contents: Content[] = [];
  for (const message of history) {
    const content = toGeminiContent(message);
    const last = contents[contents.length - 1];
    if (message.role === "tool" && last?.role === "user" && last.parts?.every((p) => p.functionResponse)) {
      last.parts.push(...(content.parts ?? []));
    } else {
      contents.push(content);
    }
  }
  return contents;
}

/** Esperas antes de cada reintento (máx. 2 reintentos, ~3 s en total). */
const RETRY_DELAYS_MS = [1000, 2000];

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal?.removeEventListener("abort", done);
      resolve();
    }
    signal?.addEventListener("abort", done, { once: true });
  });
}

export class GeminiProvider implements AiProvider {
  readonly name = "gemini";
  private readonly client: GoogleGenAI;
  private readonly model: string;

  constructor(apiKey: string, model?: string) {
    this.client = new GoogleGenAI({ apiKey });
    this.model = model || "gemini-3.5-flash-lite";
  }

  /**
   * Gemini responde 503 ("high demand") de forma intermitente. Se reintenta SOLO ante "unavailable",
   * con espera corta, y nunca si el bucle ya canceló la llamada (timeout) ni ante 429/401/400.
   */
  async generate(input: GenerateInput): Promise<ModelTurn> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.generateOnce(input);
      } catch (error) {
        const retryable =
          error instanceof AiProviderError &&
          error.kind === "unavailable" &&
          attempt < RETRY_DELAYS_MS.length &&
          !input.signal?.aborted;
        if (!retryable) throw error;
        console.warn(`[gemini] no disponible; reintento ${attempt + 1}/${RETRY_DELAYS_MS.length}`);
        await sleep(RETRY_DELAYS_MS[attempt], input.signal);
        if (input.signal?.aborted) throw error;
      }
    }
  }

  private async generateOnce(input: GenerateInput): Promise<ModelTurn> {
    const contents = buildContents(input.history);

    try {
      const response = await this.client.models.generateContent({
        model: this.model,
        contents,
        config: {
          systemInstruction: input.system,
          temperature: 0.2,
          // El bucle fija un límite de tiempo por llamada: sin esto, Gemini lo ignoraría.
          ...(input.signal ? { abortSignal: input.signal } : {}),
          ...(input.tools.length > 0
            ? {
                tools: [{
                  functionDeclarations: input.tools.map((tool) => ({
                    name: tool.name,
                    description: tool.description,
                    parametersJsonSchema: tool.parameters,
                  })),
                }],
              }
            : {}),
        },
      });

      const toolCalls: ToolCall[] = (response.functionCalls ?? []).map((call, index) => ({
        id: `gemini-${Date.now()}-${index}`,
        name: call.name ?? "",
        args: (call.args ?? {}) as Record<string, unknown>,
      }));

      const text = response.text ?? "";

      if (!text.trim() && toolCalls.length === 0) {
        throw new AiProviderError("invalid_response", "Gemini devolvió una respuesta vacía.");
      }

      return {
        text,
        toolCalls,
        provider: this.name,
        providerData: response.candidates?.[0]?.content,
        usage: {
          inputTokens: response.usageMetadata?.promptTokenCount,
          outputTokens: response.usageMetadata?.candidatesTokenCount,
        },
      };
    } catch (error) {
      if (error instanceof AiProviderError) throw error;
      console.error("[gemini] error original:", String(error instanceof Error ? error.message : error).replace(/AIza[\w-]{20,}/g, "AIza***").slice(0, 800));
      throw classifyError(error);
    }
  }
}

export function createAiProvider(): AiProvider {
  if (env.AI_PROVIDER !== "gemini") {
    throw new AiProviderError(
      "bad_request",
      "El proveedor configurado todavía no está implementado."
    );
  }

  if (!env.AI_API_KEY) {
    throw new AiProviderError(
      "auth",
      "Falta configurar AI_API_KEY en el backend."
    );
  }

  return new GeminiProvider(env.AI_API_KEY, env.AI_MODEL);
}
