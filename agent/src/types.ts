import type { RendererState } from "@a2ui/agent";

/** Chat message roles accepted by the OpenAI-compatible LLM API. */
export enum ChatRole {
  System = "system",
  User = "user",
  Assistant = "assistant",
}

/** A message exchanged with the language model. */
export interface ChatMessage {
  role: ChatRole;
  content: string;
}

/** Per-session state maintained by the UI agent. */
export interface Session {
  state: RendererState;
  history: ChatMessage[];
  turn: number;
}

/** JSON request payload accepted by the agent HTTP server. */
export interface AgentRequest {
  sessionId?: string;
  prompt?: string;
  message?: Record<string, unknown>;
}
