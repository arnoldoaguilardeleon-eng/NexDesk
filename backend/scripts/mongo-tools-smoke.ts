import { randomUUID } from "node:crypto";
import type { ObjectId } from "mongodb";
import { closeMongo, connectMongo, conversations, messages } from "../src/database/mongo.js";
import { addMessages, createConversation, getHistoryForModel, getMessages } from "../src/services/conversations.js";
import type { AddMessageInput } from "../src/services/conversations.js";
import type { AuthContext } from "../src/types/auth.js";

/**
 * Prueba de humo del guardado de turnos con herramientas (parche 7D). Solo MongoDB, sin IA.
 * Crea una conversación de prueba con un usuario inventado y la borra al terminar.
 * Uso (desde backend/): npx tsx scripts/mongo-tools-smoke.ts
 */
const org = randomUUID();
const make = (organizationId: string): AuthContext => ({
  userId: randomUUID(),
  authUserId: randomUUID(),
  email: "tools-smoke@test.com",
  fullName: "Tools Smoke",
  organizationId,
  role: "employee",
});

function check(label: string, passed: boolean, detail = "") {
  console.log(`${passed ? "OK    " : "FALLA "} ${label}${detail ? ": " + detail : ""}`);
  if (!passed) process.exitCode = 1;
}

async function expectRejected(label: string, fn: () => Promise<unknown>) {
  try {
    await fn();
    check(label, false, "debió rechazarse");
  } catch (e) {
    check(label, true, (e as Error).message);
  }
}

// Turno del modelo tal como lo devolvería un proveedor, con firmas de pensamiento inventadas.
const providerTurn = {
  role: "model",
  parts: [
    { text: "Voy a crear el ticket.", thoughtSignature: "firma-opaca-1==" },
    { functionCall: { name: "create_ticket", args: { title: "Mi laptop no enciende" } }, thoughtSignature: "firma-opaca-2==" },
  ],
};

const turn1: AddMessageInput[] = [
  { role: "user", content: "Crea un ticket: mi laptop no enciende" },
  {
    role: "assistant",
    content: "",
    toolCalls: [{ id: "call-1", name: "create_ticket", args: { title: "Mi laptop no enciende" } }],
    provider: "gemini",
    providerData: providerTurn,
  },
  {
    role: "tool",
    content: JSON.stringify({ ticket: { number: 99 } }),
    toolCallId: "call-1",
    toolName: "create_ticket",
    toolStatus: "ok",
  },
  { role: "assistant", content: "Listo, creé el ticket 99.", toolCalls: [] },
];
const turn2: AddMessageInput[] = [
  { role: "user", content: "¿Cuántos tickets tengo?" },
  { role: "assistant", content: "Tienes 3 tickets abiertos." },
];

(async () => {
  await connectMongo();
  const a = make(org);
  const otroUsuario = make(org);
  const conv = await createConversation(a, "Prueba de herramientas");
  const id = String(conv._id);

  try {
    console.log("== addMessages ==");
    const saved = await addMessages(a, id, turn1);
    check("guarda un turno completo", saved.length === 4, `${saved.length} mensajes`);
    await new Promise((r) => setTimeout(r, 20)); // evita empates de marca de tiempo entre turnos
    await addMessages(a, id, turn2);
    check("lista vacía no hace nada", (await addMessages(a, id, [])).length === 0);

    const rows = await getMessages(a, id);
    check(
      "orden real del turno",
      rows.map((m) => m.role).join(",") === "user,assistant,tool,assistant,user,assistant",
      rows.map((m) => m.role).join(" -> "),
    );
    const times = rows.map((m) => m.created_at.getTime());
    check("marcas de tiempo estrictamente crecientes", times.every((t, i) => i === 0 || t > times[i - 1]!));

    const asst = rows[1]!;
    check("conserva las llamadas propuestas", asst.tool_calls?.[0]?.name === "create_ticket" && asst.tool_calls?.[0]?.id === "call-1");
    check(
      "conserva el turno del proveedor sin cambios (firmas incluidas)",
      JSON.stringify(asst.provider_data) === JSON.stringify(providerTurn) && asst.provider === "gemini",
    );
    const tool = rows[2]!;
    check(
      "el resultado de la herramienta enlaza con su llamada",
      tool.tool_call_id === "call-1" && tool.tool_name === "create_ticket" && tool.tool_status === "ok",
    );
    check("mensaje de usuario sin campos vacíos", !("tool_calls" in rows[0]!) && !("provider_data" in rows[0]!));
    check("toolCalls: [] no se guarda", !("tool_calls" in rows[3]!));

    const convAhora = await conversations().findOne({ _id: conv._id as ObjectId });
    check(
      "updated_at de la conversación = último mensaje",
      convAhora?.updated_at.getTime() === rows[rows.length - 1]!.created_at.getTime(),
    );

    console.log("\n== getHistoryForModel ==");
    const completo = await getHistoryForModel(a, id, 6);
    check("con ventana completa devuelve los 6", completo.length === 6 && completo[0]!.role === "user");
    const corte = await getHistoryForModel(a, id, 5);
    check(
      "ventana que corta a mitad de turno empieza en un mensaje de usuario",
      corte.length === 2 && corte.map((m) => m.role).join(",") === "user,assistant",
      corte.map((m) => m.role).join(" -> "),
    );
    check("ventana sin ningún mensaje de usuario devuelve vacío", (await getHistoryForModel(a, id, 1)).length === 0);

    let sinHuerfanos = true;
    let siempreUser = true;
    for (let limit = 1; limit <= 8; limit++) {
      const h = await getHistoryForModel(a, id, limit);
      if (h.length > 0 && h[0]!.role !== "user") siempreUser = false;
      const idsVistos = new Set<string>();
      for (const m of h) {
        m.tool_calls?.forEach((c) => idsVistos.add(c.id));
        if (m.role === "tool" && !idsVistos.has(m.tool_call_id ?? "")) sinHuerfanos = false;
      }
    }
    check("en ventanas de 1 a 8 nunca empieza fuera de un usuario", siempreUser);
    check("en ventanas de 1 a 8 nunca hay un resultado sin su llamada", sinHuerfanos);

    console.log("\n== aislamiento ==");
    await expectRejected("otro usuario no puede escribir un turno", () => addMessages(otroUsuario, id, turn2));
    await expectRejected("otro usuario no puede leer el historial", () => getHistoryForModel(otroUsuario, id));
    await expectRejected("id inválido", () => addMessages(a, "abc", turn2));
  } finally {
    await messages().deleteMany({ conversation_id: conv._id as ObjectId });
    await conversations().deleteOne({ _id: conv._id as ObjectId });
    console.log("\nOK     datos de prueba eliminados");
    await closeMongo();
  }
  console.log(process.exitCode ? "\nHAY PRUEBAS FALLIDAS" : "\nTODAS LAS PRUEBAS PASARON");
})().catch((e) => {
  console.error("ERROR:", e.message);
  process.exitCode = 1;
});
