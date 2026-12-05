import type { McpServer } from "@modelcontextprotocol/server";
import type { InternalIdentity } from "../server/auth.js";
import { registerAddTicketComment } from "./addTicketComment.js";
import { registerCreateTicket } from "./createTicket.js";
import { registerGetConversationHistory } from "./getConversationHistory.js";
import { registerGetMyAccount } from "./getMyAccount.js";
import { registerGetTicketDetails } from "./getTicketDetails.js";
import { registerListTickets } from "./listTickets.js";

export function registerTools(server: McpServer, identity: InternalIdentity) {
  registerGetMyAccount(server, identity);
  registerCreateTicket(server, identity);
  registerListTickets(server, identity);
  registerGetConversationHistory(server, identity);
  registerGetTicketDetails(server, identity);
  registerAddTicketComment(server, identity);
}
