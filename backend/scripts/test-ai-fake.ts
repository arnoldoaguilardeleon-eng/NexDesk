import { scriptedProvider, textTurn, toolTurn } from "../src/ai/scripted.js";
import { AiProviderError } from "../src/ai/types.js";
import type { GenerateInput } from "../src/ai/types.js";

/** Prueba del proveedor falso (sin IA, sin bases de datos, sin variables de entorno). */
let failures = 0;
function check(label: string, passed: boolean, detail = "") {
  console.log(`${passed ? "OK    " : "FALLA "} ${label}${detail ? ": " + detail : ""}`);
  if (!passed) failures++;
}

const base = (text: string): GenerateInput => ({ system: "sys", history: [{ role: "user", content: text }], tools: [] });

(async () => {
  const p1 = scriptedProvider([textTurn("Hola")]);
  const r1 = await p1.generate(base("hi"));
  check("devuelve un turno de solo texto", r1.text === "Hola" && r1.toolCalls.length === 0 && r1.provider === "fake");

  const p2 = scriptedProvider([toolTurn([{ name: "create_ticket", args: { title: "x" } }]), textTurn("Listo")]);
  const a = await p2.generate(base("crea"));
  const b = await p2.generate(base("sigue"));
  check("sigue el guion en orden", a.toolCalls[0]?.name === "create_ticket" && a.toolCalls[0]?.id === "call-1" && b.text === "Listo");

  const p3 = scriptedProvider([toolTurn([{ name: "list_tickets", args: {} }])]);
  let todasPiden = true;
  for (let i = 0; i < 5; i++) if ((await p3.generate(base("x"))).toolCalls.length !== 1) todasPiden = false;
  check("al acabarse el guion repite el último paso (simula un bucle)", todasPiden);

  const p4 = scriptedProvider([new AiProviderError("rate_limit", "cuota", 30)]);
  try {
    await p4.generate(base("x"));
    check("un paso de error se lanza", false, "no lanzó");
  } catch (e) {
    check("un paso de error se lanza con su clasificación", e instanceof AiProviderError && e.kind === "rate_limit" && e.retryAfterSeconds === 30);
  }

  const p5 = scriptedProvider([(input) => textTurn(`recibí ${input.history.length} mensaje(s)`)]);
  const r5 = await p5.generate(base("hola"));
  check("un paso función decide según la entrada", r5.text === "recibí 1 mensaje(s)");
  check("registra las entradas recibidas", p5.calls.length === 1 && p5.calls[0]?.system === "sys");

  try {
    scriptedProvider([]);
    check("guion vacío se rechaza", false);
  } catch {
    check("guion vacío se rechaza", true);
  }

  console.log(failures === 0 ? "\nTODAS LAS PRUEBAS PASARON" : `\n${failures} PRUEBA(S) FALLARON`);
  process.exitCode = failures === 0 ? 0 : 1;
})();
