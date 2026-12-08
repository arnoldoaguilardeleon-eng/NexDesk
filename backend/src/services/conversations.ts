import { ObjectId } from "mongodb";
import { conversations, messages } from "../database/mongo.js";
import type { MessageDoc, StoredToolCall } from "../database/mongo.js";
import type { AuthContext } from "../types/auth.js";
import { ServiceError } from "./tickets.js";

export interface AddMessageInput {
  role: MessageDoc["role"];
  content: string;
  ticketId?: string;
  toolCalls?: StoredToolCall[];
  toolCallId?: string;
  toolName?: string;
  toolStatus?: "ok" | "error";
  provider?: string;
  providerData?: unknown;
}

/** Campos opcionales del mensaje, solo los que vienen informados (no se guardan nulos). */
function optionalFields(input: AddMessageInput) {
  return {
    ...(input.ticketId ? { ticket_id: input.ticketId } : {}),
    ...(input.toolCalls?.length ? { tool_calls: input.toolCalls } : {}),
    ...(input.toolCallId ? { tool_call_id: input.toolCallId } : {}),
    ...(input.toolName ? { tool_name: input.toolName } : {}),
    ...(input.toolStatus ? { tool_status: input.toolStatus } : {}),
    ...(input.provider ? { provider: input.provider } : {}),
    ...(input.providerData !== undefined ? { provider_data: input.providerData } : {}),
  };
}

function toObjectId(id: string): ObjectId {
  if (!/^[a-f0-9]{24}$/i.test(id)) throw new ServiceError(400, "Id de conversación inválido");
  return new ObjectId(id);
}

/** Busca la conversación solo si pertenece a este usuario y a esta organización. */
async function findOwnConversation(auth: AuthContext, id: string) {
  const conv = await conversations().findOne({
    _id: toObjectId(id),
    user_id: auth.userId,
    organization_id: auth.organizationId,
  });
  if (!conv) throw new ServiceError(404, "Conversación no encontrada");
  return conv;
}

export async function createConversation(auth: AuthContext, title = "Nueva conversación") {
  const now = new Date();
  const doc = {
    user_id: auth.userId,
    organization_id: auth.organizationId,
    title,
    created_at: now,
    updated_at: now,
  };
  const { insertedId } = await conversations().insertOne(doc as never);
  return { _id: insertedId, ...doc };
}

export async function addMessage(auth: AuthContext, conversationId: string, input: AddMessageInput) {
  const conv = await findOwnConversation(auth, conversationId);
  const doc = {
    conversation_id: conv._id,
    user_id: auth.userId,
    organization_id: auth.organizationId,
    ...optionalFields(input),
    role: input.role,
    content: input.content,
    created_at: new Date(),
  };
  const { insertedId } = await messages().insertOne(doc as never);
  await conversations().updateOne({ _id: conv._id }, { $set: { updated_at: doc.created_at } });
  return { _id: insertedId, ...doc };
}

/**
 * Guarda varios mensajes de UN mismo turno de chat (usuario, llamadas, resultados y respuesta)
 * con una sola inserción. Cada mensaje recibe un milisegundo más que el anterior para conservar
 * el orden real aunque se guarden juntos. Se llama al terminar el turno: si el modelo falla a la
 * mitad no queda una llamada a herramienta sin su resultado.
 */
export async function addMessages(auth: AuthContext, conversationId: string, inputs: AddMessageInput[]) {
  if (inputs.length === 0) return [];
  const conv = await findOwnConversation(auth, conversationId);
  const base = Date.now();
  const docs = inputs.map((input, i) => ({
    conversation_id: conv._id,
    user_id: auth.userId,
    organization_id: auth.organizationId,
    ...optionalFields(input),
    role: input.role,
    content: input.content,
    created_at: new Date(base + i),
  }));
  await messages().insertMany(docs as never[]);
  await conversations().updateOne({ _id: conv._id }, { $set: { updated_at: docs[docs.length - 1]!.created_at } });
  return docs;
}

export async function listConversations(auth: AuthContext, limit = 20) {
  return conversations()
    .find({ user_id: auth.userId, organization_id: auth.organizationId })
    .sort({ updated_at: -1 })
    .limit(limit)
    .toArray();
}

export async function getMessages(auth: AuthContext, conversationId: string, limit = 50) {
  const conv = await findOwnConversation(auth, conversationId);
  const rows = await messages()
    .find({ conversation_id: conv._id, user_id: auth.userId, organization_id: auth.organizationId })
    .sort({ created_at: -1, _id: -1 }) // _id desempata mensajes con la misma marca de tiempo
    .limit(limit)
    .toArray();
  return rows.reverse();
}

/**
 * Historial para el modelo: los últimos `limit` mensajes, recortados para empezar siempre en un
 * mensaje "user". Así el corte nunca separa una llamada a herramienta de su resultado.
 */
export async function getHistoryForModel(auth: AuthContext, conversationId: string, limit = 40) {
  const rows = await getMessages(auth, conversationId, limit);
  const firstUser = rows.findIndex((m) => m.role === "user");
  return firstUser === -1 ? [] : rows.slice(firstUser);
}

/** Borra una conversación propia y todos sus mensajes. Para cualquier otro usuario responde 404. */
export async function deleteConversation(auth: AuthContext, conversationId: string) {
  const conv = await findOwnConversation(auth, conversationId);
  const owner = { user_id: auth.userId, organization_id: auth.organizationId };
  await messages().deleteMany({ conversation_id: conv._id, ...owner });
  await conversations().deleteOne({ _id: conv._id, ...owner });
}
