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
  if (status >= 500 || /timeout|fetch failed|network/i.test(message)) {
    return new AiProviderError("unavailable", "Gemini no está disponible temporalmente.");
  }
  return new AiProviderError("bad_request", "Gemini no pudo procesar la solicitud.");
}

function toGeminiContent(message: ChatMessage): Content {
  if (message.role === "user") {
    return { role: "user", parts: [{ text: message.content }] };
  }

  if (message.role === "assistant") {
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

export class GeminiProvider implements AiProvider {
  readonly name = "gemini";
  private readonly client: GoogleGenAI;
  private readonly model: string;

  constructor(apiKey: string, model?: string) {
    this.client = new GoogleGenAI({ apiKey });
    this.model = model || "gemini-3.5-flash-lite";
  }

  async generate(input: GenerateInput): Promise<ModelTurn> {
    const contents = input.history.map(toGeminiContent);

    try {
      const response = await this.client.models.generateContent({
        model: this.model,
        contents,
        config: {
          systemInstruction: input.system,
          temperature: 0.2,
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
        usage: {
          inputTokens: response.usageMetadata?.promptTokenCount,
          outputTokens: response.usageMetadata?.candidatesTokenCount,
        },
      };
    } catch (error) {
      if (error instanceof AiProviderError) throw error;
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
