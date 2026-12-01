import { ObjectId } from "mongodb";
import { pool } from "../src/database/pg.js";
import {
  closeMongo,
  connectMongo,
  conversations,
  messages,
} from "../src/database/mongo.js";
import {
  createConversation,
} from "../src/services/conversations.js";
import { runChatTurn } from "../src/ai/chatService.js";
import {
  scriptedProvider,
  textTurn,
  toolTurn,
} from "../src/ai/scripted.js";
import type { AuthContext, Role } from "../src/types/auth.js";

interface UserRow {
  user_id: string;
  auth_user_id: string;
  email: string;
  full_name: string;
  organization_id: string;
  role: Role;
}

let failures = 0;
let mongoConnected = false;
const testConversationIds: string[] = [];

function check(label: string, passed: boolean, detail = "") {
  console.log(
    `${passed ? "OK    " : "FALLA "} ${label}${detail ? ": " + detail : ""}`,
  );
  if (!passed) failures++;
}

async function authOf(email: string): Promise<AuthContext> {
  const { rows } = await pool.query<UserRow>(
    `select
       u.id as user_id,
       u.auth_user_id,
       u.email,
       u.full_name,
       om.organization_id,
       om.role
     from users u
     join organization_members om on om.user_id = u.id
     where u.email = $1
     order by om.organization_id
     limit 1`,
    [email],
  );

  const user = rows[0];
  if (!user) throw new Error(`No se encontró el usuario ${email}`);

  return {
    userId: user.user_id,
    authUserId: user.auth_user_id,
    email: user.email,
    fullName: user.full_name,
    organizationId: user.organization_id,
    role: user.role,
  };
}

async function main() {
  console.log("Conectando con MongoDB...");
  await connectMongo();
  mongoConnected = true;

  const employee = await authOf("empleado@test.com");
  const admin = await authOf("admin@test.com");

  console.log("\n== 1. Integración empleado: IA simulada + MCP real + MongoDB ==");

  const employeeConversation = await createConversation(
    employee,
    "Prueba automática de integración",
  );
  const employeeConversationId = String(employeeConversation._id);
  testConversationIds.push(employeeConversationId);

  const employeeProvider = scriptedProvider([
    toolTurn([{ name: "get_my_account", args: {} }]),
    textTurn("La consulta MCP se ejecutó correctamente."),
  ]);

  const employeeResult = await runChatTurn({
    auth: employee,
    conversationId: employeeConversationId,
    message: "Consulta mi cuenta.",
    provider: employeeProvider,
  });

  check(
    "el servicio devuelve una respuesta",
    !employeeResult.failed &&
      employeeResult.reply === "La consulta MCP se ejecutó correctamente.",
    employeeResult.reply,
  );

  check(
    "el modelo recibió las herramientas permitidas",
    employeeProvider.calls[0]?.tools.some((t) => t.name === "get_my_account") === true &&
      employeeProvider.calls[0]?.tools.some((t) => t.name === "create_ticket") === true &&
      employeeProvider.calls[0]?.tools.some((t) => t.name === "get_conversation_history") === false,
    employeeProvider.calls[0]?.tools.map((t) => t.name).join(", "),
  );

  check(
    "el modelo recibió el resultado real de MCP",
    employeeProvider.calls[1]?.history.some(
      (m) => m.role === "tool" && m.toolName === "get_my_account",
    ) === true,
  );

  const toolMessage = employeeProvider.calls[1]?.history.find(
    (m) => m.role === "tool" && m.toolName === "get_my_account",
  );

  let accountRole: string | undefined;
  if (toolMessage?.role === "tool") {
    try {
      accountRole = JSON.parse(toolMessage.content).role;
    } catch {
      accountRole = undefined;
    }
  }

  check(
    "MCP devolvió la identidad del empleado",
    accountRole === "employee",
    `role=${accountRole}`,
  );

  check(
    "se ejecutó una herramienta MCP correctamente",
    employeeResult.toolsUsed.some(
      (tool) => tool.name === "get_my_account" && tool.status === "ok",
    ),
  );

  console.log("\n== 2. Persistencia del turno en MongoDB ==");

  const storedMessages = await messages()
    .find({ conversation_id: employeeConversation._id })
    .sort({ created_at: 1 })
    .toArray();

  check(
    "se guardaron los cuatro mensajes del turno",
    storedMessages.length === 4,
    `${storedMessages.length} mensajes`,
  );

  check(
    "se conservó el orden user -> assistant -> tool -> assistant",
    storedMessages.map((m) => m.role).join(" -> ") ===
      "user -> assistant -> tool -> assistant",
    storedMessages.map((m) => m.role).join(" -> "),
  );

  check(
    "se guardó la llamada a la herramienta",
    storedMessages[1]?.tool_calls?.[0]?.name === "get_my_account",
  );

  check(
    "se guardó el resultado de MCP",
    storedMessages[2]?.tool_name === "get_my_account" &&
      storedMessages[2]?.tool_status === "ok",
  );

  check(
    "se guardó el proveedor simulado",
    storedMessages[1]?.provider === "fake",
  );

  console.log("\n== 3. Restricción de herramientas para admin ==");

  const adminConversation = await createConversation(
    admin,
    "Prueba de permisos de integración",
  );
  const adminConversationId = String(adminConversation._id);
  testConversationIds.push(adminConversationId);

  const adminProvider = scriptedProvider([
    textTurn("Prueba de permisos completada."),
  ]);

  const adminResult = await runChatTurn({
    auth: admin,
    conversationId: adminConversationId,
    message: "Hola.",
    provider: adminProvider,
  });

  const adminTools = adminProvider.calls[0]?.tools ?? [];

  check(
    "admin recibe get_my_account",
    adminTools.some((t) => t.name === "get_my_account"),
  );

  check(
    "admin NO recibe create_ticket",
    !adminTools.some((t) => t.name === "create_ticket"),
  );

  check(
    "la conversación de admin también funciona",
    !adminResult.failed &&
      adminResult.reply === "Prueba de permisos completada.",
  );

  console.log(
    failures === 0
      ? "\nTODAS LAS PRUEBAS DE INTEGRACIÓN PASARON"
      : `\n${failures} PRUEBA(S) FALLARON`,
  );
}

main()
  .catch((error) => {
    console.error(
      "\nERROR:",
      error instanceof Error ? error.message : error,
    );
    failures++;
  })
  .finally(async () => {
    if (mongoConnected) {
      for (const id of testConversationIds) {
        const objectId = new ObjectId(id);
        await messages().deleteMany({ conversation_id: objectId });
        await conversations().deleteOne({ _id: objectId });
      }

      await closeMongo();
      console.log("\nConversaciones temporales eliminadas.");
    }

    await pool.end();
    process.exitCode = failures === 0 ? 0 : 1;
  });
