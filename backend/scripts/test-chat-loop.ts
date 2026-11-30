import { ChatLoopError, runModelLoop } from "../src/ai/loop.js";
import type { LoopInput, ToolResult } from "../src/ai/loop.js";
import { scriptedProvider, textTurn, toolTurn } from "../src/ai/scripted.js";
import type { ScriptStep } from "../src/ai/scripted.js";
import { AiProviderError } from "../src/ai/types.js";
import type { ChatMessage, ToolSpec } from "../src/ai/types.js";

/** Prueba del bucle de Function Calling con proveedor y herramientas falsos: sin IA, sin bases de datos. */
let failures = 0;
function check(label: string, passed: boolean, detail = "") {
  console.log(`${passed ? "OK    " : "FALLA "} ${label}${detail ? ": " + detail : ""}`);
  if (!passed) failures++;
}

const TOOLS: ToolSpec[] = ["get_my_account", "create_ticket", "list_tickets"].map((name) => ({
  name,
  description: name,
  parameters: { type: "object" },
}));
const userMsg = (content: string): ChatMessage => ({ role: "user", content });

/** Arma una ejecución con herramientas falsas y registra qué se ejecutó. */
function setup(steps: ScriptStep[], overrides: Partial<LoopInput> = {}, exec?: (n: string, a: Record<string, unknown>) => Promise<ToolResult>) {
  const provider = scriptedProvider(steps);
  const executed: Array<{ name: string; args: Record<string, unknown> }> = [];
  const input: LoopInput = {
    provider,
    system: "SISTEMA",
    history: [userMsg("hola")],
    tools: TOOLS,
    executeTool: async (name, args) => {
      executed.push({ name, args });
      return exec ? exec(name, args) : { text: JSON.stringify({ ok: true, name }), isError: false };
    },
    log: () => {}, // silencia los registros del servidor en esta prueba
    ...overrides,
  };
  return { provider, executed, input };
}

async function failure(input: LoopInput): Promise<ChatLoopError | Error | null> {
  try {
    await runModelLoop(input);
    return null;
  } catch (e) {
    return e as Error;
  }
}

(async () => {
  console.log("== flujo normal ==");
  {
    const { provider, input } = setup([textTurn("Hola, ¿en qué te ayudo?")]);
    const out = await runModelLoop(input);
    check("respuesta de solo texto", out.reply === "Hola, ¿en qué te ayudo?" && out.iterations === 1 && !out.truncated);
    check("devuelve solo el mensaje del asistente", out.messages.length === 1 && out.messages[0]!.role === "assistant");
    check("el proveedor recibe un historial copiado, no el original", provider.calls[0]!.history !== input.history && provider.calls[0]!.history.length === 1);
    check("el proveedor recibe el sistema y las herramientas", provider.calls[0]!.system === "SISTEMA" && provider.calls[0]!.tools.length === 3);
  }
  {
    const firma = { parts: [{ thoughtSignature: "S1" }] };
    const { provider, executed, input } = setup([
      { ...toolTurn([{ name: "get_my_account", args: {} }]), providerData: firma },
      textTurn("Eres un empleado."),
    ]);
    const out = await runModelLoop(input);
    check("ejecuta la herramienta propuesta", executed.length === 1 && executed[0]!.name === "get_my_account");
    check(
      "mensajes del turno: asistente(llamada) -> herramienta -> asistente",
      out.messages.map((m) => m.role).join(",") === "assistant,tool,assistant",
      out.messages.map((m) => m.role).join(" -> "),
    );
    const segunda = provider.calls[1]!.history;
    check("la 2ª llamada ve el resultado como último mensaje", segunda[segunda.length - 1]!.role === "tool");
    const reenviado = segunda[1] as Extract<ChatMessage, { role: "assistant" }>;
    check("conserva el turno del proveedor intacto (firmas) al reenviar", JSON.stringify(reenviado.providerData) === JSON.stringify(firma));
    const tool = out.messages[1] as Extract<ChatMessage, { role: "tool" }>;
    check("el resultado enlaza con su llamada", tool.toolCallId === "call-1" && tool.toolName === "get_my_account" && tool.toolStatus === "ok");
    check("registra las herramientas usadas", out.toolsUsed.length === 1 && out.toolsUsed[0]!.status === "ok" && out.iterations === 2);
  }
  {
    const { executed, input } = setup(
      [toolTurn([{ name: "create_ticket", args: { title: "x" } }]), textTurn("No tienes permiso.")],
      {},
      async () => ({ text: "Sin permiso: Solo los empleados pueden crear tickets", isError: true }),
    );
    const out = await runModelLoop(input);
    const tool = out.messages[1] as Extract<ChatMessage, { role: "tool" }>;
    check("un error de herramienta llega al modelo y el turno continúa", executed.length === 1 && tool.toolStatus === "error" && out.reply === "No tienes permiso.");
  }

  console.log("\n== validación: el modelo propone, el backend decide ==");
  {
    const { executed, input } = setup([toolTurn([{ name: "delete_everything", args: {} }]), textTurn("No pude hacerlo.")]);
    const out = await runModelLoop(input);
    const tool = out.messages[1] as Extract<ChatMessage, { role: "tool" }>;
    check("herramienta fuera de la lista NO se ejecuta", executed.length === 0 && tool.toolStatus === "error");
    check("el modelo recibe un error claro y puede corregirse", tool.content.includes("no existe o no está permitida") && out.reply === "No pude hacerlo.");
  }
  {
    const { executed, input } = setup([
      toolTurn([{ name: "list_tickets", args: [] as unknown as Record<string, unknown> }]),
      textTurn("Listo."),
    ]);
    const out = await runModelLoop(input);
    check("argumentos que no son un objeto no se ejecutan", executed.length === 0 && (out.messages[1] as { toolStatus: string }).toolStatus === "error");
  }
  {
    const cinco = Array.from({ length: 5 }, (_, i) => ({ name: "list_tickets", args: {}, id: `c${i + 1}` }));
    const { executed, input } = setup([toolTurn(cinco), textTurn("Hecho.")], { maxCallsPerTurn: 3 });
    const out = await runModelLoop(input);
    const estados = out.messages.filter((m) => m.role === "tool").map((m) => (m as { toolStatus: string }).toolStatus).join(",");
    check("máximo 3 llamadas por paso; las demás se rechazan", executed.length === 3 && estados === "ok,ok,ok,error,error", estados);
    check("cada llamada recibe su resultado, en orden y con su id", out.messages.filter((m) => m.role === "tool").map((m) => (m as { toolCallId: string }).toolCallId).join(",") === "c1,c2,c3,c4,c5");
  }

  console.log("\n== límites ==");
  {
    const { provider, input } = setup([toolTurn([{ name: "list_tickets", args: {} }])], { maxIterations: 3 });
    const out = await runModelLoop(input);
    check("un modelo que pide herramientas sin parar se corta", out.truncated && provider.calls.length === 3 && out.iterations === 3, `${provider.calls.length} llamadas al modelo`);
    check("tras cortar, el último mensaje es del asistente", out.messages[out.messages.length - 1]!.role === "assistant" && out.messages.length === 7, `${out.messages.length} mensajes`);
    check("devuelve un mensaje claro al usuario", out.reply.includes("No pude completar"));
  }
  {
    const { input } = setup([toolTurn([{ name: "get_my_account", args: {} }]), textTurn("ok")], { maxToolResultChars: 100 }, async () => ({ text: "x".repeat(20000), isError: false }));
    const out = await runModelLoop(input);
    const tool = out.messages[1] as Extract<ChatMessage, { role: "tool" }>;
    check("resultados enormes se truncan", tool.content.length < 200 && tool.content.endsWith("[Resultado truncado]"), `${tool.content.length} caracteres`);
  }
  {
    const e = await failure(setup([textTurn("x")], { history: [{ role: "assistant", content: "hola" }] }).input);
    check("rechaza un historial que termina en 'assistant'", e !== null && !(e instanceof ChatLoopError));
    const e2 = await failure(setup([textTurn("x")], { history: [] }).input);
    check("rechaza un historial vacío", e2 !== null && !(e2 instanceof ChatLoopError));
  }

  console.log("\n== fallos ==");
  {
    const { input } = setup([toolTurn([{ name: "get_my_account", args: {} }]), textTurn("ok")], {}, async () => {
      throw new Error("conexión a postgres://usuario:secreto@host falló");
    });
    const out = await runModelLoop(input);
    const tool = out.messages[1] as Extract<ChatMessage, { role: "tool" }>;
    check("una excepción de la herramienta se convierte en error del turno", tool.toolStatus === "error" && out.reply === "ok");
    check("el modelo NO ve el detalle interno de la excepción", !tool.content.includes("secreto") && !tool.content.includes("postgres"), tool.content);
  }
  {
    const e = await failure(setup([new AiProviderError("rate_limit", "cuota", 30)]).input);
    check(
      "fallo del proveedor sin herramientas: no queda nada que guardar",
      e instanceof ChatLoopError && e.partial.length === 0 && e.original instanceof AiProviderError && e.original.kind === "rate_limit",
    );
  }
  {
    const e = await failure(setup([toolTurn([{ name: "get_my_account", args: {} }]), new AiProviderError("unavailable", "caído")]).input);
    const parcial = e instanceof ChatLoopError ? e.partial : [];
    check(
      "fallo después de ejecutar una herramienta: se conserva lo ocurrido",
      e instanceof ChatLoopError && parcial.map((m) => m.role).join(",") === "assistant,tool,assistant",
      parcial.map((m) => m.role).join(" -> "),
    );
    check("el turno parcial termina en el asistente y dice qué se hizo", parcial[parcial.length - 1]!.content.includes("get_my_account (correcta)"));
    check("el error original sigue disponible para el llamador", e instanceof ChatLoopError && e.original instanceof AiProviderError && e.original.kind === "unavailable");
  }
  {
    const e = await failure(setup([textTurn("   ")]).input);
    check("respuesta vacía del modelo se trata como respuesta inválida", e instanceof ChatLoopError && e.original instanceof AiProviderError && e.original.kind === "invalid_response");
  }

  console.log(failures === 0 ? "\nTODAS LAS PRUEBAS PASARON" : `\n${failures} PRUEBA(S) FALLARON`);
  process.exitCode = failures === 0 ? 0 : 1;
})();
