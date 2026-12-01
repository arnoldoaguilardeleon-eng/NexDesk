export type Role = 'admin' | 'technician' | 'employee'

/** Respuesta de GET /me */
export interface Profile {
  userId: string
  authUserId: string
  email: string
  fullName: string
  organizationId: string
  role: Role
}

/** GET /chat/conversations y POST /chat/conversations */
export interface Conversation {
  id: string
  title: string
  created_at: string
  updated_at: string
}

/** GET /chat/conversations/:id/messages (incluye mensajes de herramientas) */
export interface StoredMessage {
  id: string
  role: 'user' | 'assistant' | 'tool'
  content: string
  tool_name?: string
  tool_status?: 'ok' | 'error'
  created_at: string
}

export interface ToolUse {
  name: string
  status: 'ok' | 'error'
}

/** POST /chat/conversations/:id/messages */
export interface ChatTurnResult {
  conversationId: string
  reply: string
  truncated: boolean
  iterations: number
  toolsUsed: ToolUse[]
  failed: boolean
}
