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

/** GET /organization */
export interface Organization {
  id: string
  name: string
  plan: 'free' | 'pro'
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

export type TicketStatus = 'open' | 'in_progress' | 'on_hold' | 'resolved' | 'closed'
export type TicketPriority = 'low' | 'medium' | 'high' | 'critical'

export type SlaState = 'ok' | 'at_risk' | 'breached' | 'met' | 'missed' | 'none'
export interface Sla {
  targetHours: number
  dueAt: string
  state: SlaState
}

/** GET /tickets */
export interface Ticket {
  id: string
  number: string | number
  title: string
  description: string
  category: string
  priority: TicketPriority
  status: TicketStatus
  assigned_to: string | null
  reporter_name: string | null
  assignee_name: string | null
  created_at: string
  updated_at: string
  resolved_at: string | null
  sla: Sla
}

export interface TicketComment {
  id: string
  body: string
  created_at: string
  author_name: string
  author_role: Role | null
}

export interface TicketEvent {
  id: string
  type: 'created' | 'status_changed' | 'priority_changed' | 'assigned' | 'unassigned'
  from_value: string | null
  to_value: string | null
  from_name: string | null
  to_name: string | null
  source: 'api' | 'mcp' | 'system'
  actor_name: string | null
  created_at: string
}

/** GET /tickets/:id */
export interface TicketDetails extends Ticket {
  comments: TicketComment[]
  events: TicketEvent[]
}

/** GET /stats */
export interface Stats {
  scope: 'organization' | 'assigned' | 'mine'
  totals: { total: number; active: number; resolved: number; unassigned: number | null }
  byStatus: { status: TicketStatus; count: number }[]
  byPriority: { priority: TicketPriority; count: number }[]
  byAssignee: { name: string; count: number }[]
  avgResolutionHours: number | null
  resolvedWithDate: number
  daily: { day: string; created: number; resolved: number }[]
  sla: {
    targets: Record<string, number>
    breached: number
    atRisk: number
    met: number
    missed: number
    compliancePct: number | null
    alerts: {
      id: string
      number: number
      title: string
      priority: TicketPriority
      state: SlaState
      dueAt: string
      assignee: string | null
    }[]
  }
}
