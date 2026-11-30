import { AiProviderError } from "./types.js";
import type { AiProvider, GenerateInput, ModelTurn, ToolCall } from "./types.js";

/** Un paso del guion: un turno fijo, un error que se lanza, o una función que decide según la entrada. */
export type ScriptStep = ModelTurn | AiProviderError | ((input: GenerateInput) => ModelTurn);

export interface ScriptedProvider extends AiProvider {
  /** Entradas recibidas, en orden: permite comprobar qué historial y herramientas llegaron al "modelo". */
  readonly calls: GenerateInput[];
}

/**
 * Proveedor falso para probar el chat sin gastar cuota. Responde según un guion: cada llamada
 * consume el siguiente paso, y cuando se acaba repite el último (útil para simular un modelo que
 * pide herramientas sin parar y comprobar el límite de iteraciones).
 */
export function scriptedProvider(steps: ScriptStep[], name = "fake"): ScriptedProvider {
  if (steps.length === 0) throw new Error("El guion necesita al menos un paso");
  const calls: GenerateInput[] = [];
  let next = 0;
  return {
    name,
    calls,
    async generate(input) {
      calls.push(input);
      const step = steps[Math.min(next, steps.length - 1)]!;
      next++;
      if (step instanceof AiProviderError) throw step;
      return typeof step === "function" ? step(input) : step;
    },
  };
}

/** Turno del modelo con solo texto. */
export function textTurn(text: string, provider = "fake"): ModelTurn {
  return { text, toolCalls: [], provider };
}

/** Turno del modelo que propone ejecutar herramientas. */
export function toolTurn(calls: Array<Pick<ToolCall, "name" | "args"> & { id?: string }>, provider = "fake"): ModelTurn {
  return {
    text: "",
    toolCalls: calls.map((c, i) => ({ id: c.id ?? `call-${i + 1}`, name: c.name, args: c.args })),
    provider,
  };
}
