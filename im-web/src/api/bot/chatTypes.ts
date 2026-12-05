/** Bot 对话相关类型（WeKnora 字段经 bot-platform 代理原样返回） */

export interface BotTopic {
  id: string;
  title?: string;
  created_at?: string;
  updated_at?: string;
}

export interface BotConversationSummary {
  tenantId: number;
  sessionId?: string;
  title?: string;
  updatedAt?: string;
}

export interface WkToolCall {
  id: string;
  name: string;
  args?: Record<string, unknown>;
  result?: { success?: boolean; output?: string; error?: string };
}

export interface WkAgentStep {
  iteration?: number;
  thought?: string;
  progress?: string;
  tool_calls?: WkToolCall[];
}

export interface WkReference {
  id?: string;
  knowledge_id?: string;
  knowledge_title?: string;
  content?: string;
  score?: number;
}

export interface CollaborationTask {
  id: string;
  name: string;
  display_name?: string;
  agent_id?: string;
  run_id?: string;
  status: string;
  progress?: { phase?: string; tool_name?: string; iteration?: number };
  prompt_id?: string;
  latest_message?: string;
}

export interface CollaborationStatus {
  group_id: string;
  revision: number;
  tasks: CollaborationTask[];
}

export interface WkPendingPrompt {
  id: string;
  kind: string;
  status?: string;
  delegated_task?: string;
  request?: Record<string, unknown>;
  tool_call_id?: string;
}

export interface WkMessage {
  id: string;
  session_id?: string;
  request_id?: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  created_at?: string;
  is_completed?: boolean;
  run_state?: string;
  agent_steps?: WkAgentStep[];
  knowledge_references?: WkReference[];
  collaboration_status?: CollaborationStatus;
  pending_prompt?: WkPendingPrompt;
  delegated_prompts?: WkPendingPrompt[];
}

/** WeKnora SSE 事件 */
export interface WkStreamEvent {
  id?: string;
  response_type: string;
  content?: string;
  done?: boolean;
  session_id?: string;
  assistant_message_id?: string;
  knowledge_references?: WkReference[];
  data?: Record<string, unknown>;
}

export interface WkListResponse<T> {
  success?: boolean;
  data: T[];
  total?: number;
}

export interface WkItemResponse<T> {
  success?: boolean;
  data: T;
}

export interface AskUserRequest {
  question?: string;
  options?: string[];
  multi_select?: boolean;
  allow_free_text?: boolean;
  fields?: { name: string; label?: string; type: string; required?: boolean; options?: string[] }[];
}

export interface AuditRecord {
  id: number;
  requestId: string;
  boximUserId: number;
  boximUserName?: string;
  weknoraUserId: string;
  tenantId: number;
  sessionId: string;
  weknoraMessageId?: string;
  direction: number;
  content?: string;
  attachments?: Record<string, unknown>[] | null;
  toolCalls?: { toolCallId: string; name: string; arguments: string; success?: boolean; error?: string }[] | null;
  delegations?: { agentId: string; agentName: string; taskName: string; task: string; status: string; summary: string }[] | null;
  references?: { chunkId: string; knowledgeId: string; knowledgeTitle: string; score?: number }[] | null;
  sensitiveHits?: { word: string; count: number }[] | null;
  action: number;
  status: number;
  durationMs?: number;
  terminal?: number;
  clientIp?: string;
  createdTime: string;
}

export interface AuditPage {
  total: number;
  page: number;
  size: number;
  records: AuditRecord[];
}

export interface AuditQuery {
  boximUserId?: number;
  tenantId?: number;
  sessionId?: string;
  direction?: number;
  action?: number;
  status?: number;
  from?: number;
  to?: number;
  page?: number;
  size?: number;
}
