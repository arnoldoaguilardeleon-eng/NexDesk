import { MongoClient, ObjectId } from "mongodb";
import type { Collection, Db } from "mongodb";
import { env } from "../config/env.js";

export interface ConversationDoc {
  _id: ObjectId;
  user_id: string;
  organization_id: string;
  title: string;
  created_at: Date;
  updated_at: Date;
}

/** Llamada a una herramienta propuesta por el modelo. */
export interface StoredToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface MessageDoc {
  _id: ObjectId;
  conversation_id: ObjectId;
  user_id: string;
  organization_id: string;
  ticket_id?: string;
  role: "user" | "assistant" | "tool";
  content: string;
  /** Solo en mensajes "assistant": herramientas que el modelo propuso en ese turno. */
  tool_calls?: StoredToolCall[];
  /** Solo en mensajes "tool": id de la llamada a la que responden y su resultado (en `content`). */
  tool_call_id?: string;
  tool_name?: string;
  tool_status?: "ok" | "error";
  /**
   * Turno completo del modelo tal como lo devolvió el proveedor (incluye las firmas de pensamiento
   * de Gemini). Es opaco y solo lo interpreta el adaptador de `provider`. Nunca se expone por la API.
   */
  provider?: string;
  provider_data?: unknown;
  created_at: Date;
}

const client = new MongoClient(env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
let db: Db | null = null;

function getDb(): Db {
  if (!db) throw new Error("MongoDB no está conectado");
  return db;
}

export const conversations = (): Collection<ConversationDoc> => getDb().collection<ConversationDoc>("conversations");
export const messages = (): Collection<MessageDoc> => getDb().collection<MessageDoc>("messages");

/** Conecta y crea los índices (crear un índice que ya existe no hace nada). */
export async function connectMongo() {
  await client.connect();
  db = client.db(env.MONGODB_DB);

  await conversations().createIndex({ user_id: 1, organization_id: 1, updated_at: -1 });
  await messages().createIndex({ conversation_id: 1, created_at: 1 });
  await messages().createIndex({ user_id: 1, created_at: -1 });
}

export async function pingMongo() {
  await getDb().command({ ping: 1 });
}

export async function closeMongo() {
  await client.close();
  db = null;
}
