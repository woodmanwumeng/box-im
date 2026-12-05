import type { AskUserRequest, CollaborationTask, WkMessage, WkReference, WkStreamEvent } from '@/api/bot/chatTypes';

/** 协调智能体内部使用的协作工具，只在子任务面板中展示 */
const PLUMBING_TOOLS = new Set(['wait_agent', 'list_agents', 'send_message', 'interrupt_agent']);

export const TASK_STATUS_LABELS: Record<string, string> = {
  queued: '排队中',
  running: '运行中',
  waiting: '等待审批',
  succeeded: '成功',
  failed: '失败',
  interrupted: '已中断',
  cancelled: '已取消',
  cancelling: '取消中',
  needs_attention: '需要关注',
  rejected: '已拒绝',
  unknown: '未知'
};

export type TurnStatus = 'streaming' | 'done' | 'error' | 'stopped' | 'awaiting';

export interface BotStep {
  id: string;
  name: string;
  delegate: boolean;
  taskName?: string;
  agentId?: string;
  args?: string;
  result?: string;
  success?: boolean;
  pending: boolean;
}

export interface BotPrompt {
  pendingId: string;
  kind: string;
  description?: string;
  toolName?: string;
  args?: string;
  delegatedTask?: string;
  request?: AskUserRequest;
  resolved: boolean;
  suspended?: boolean;
}

interface AnswerSegment {
  key: string;
  text: string;
  superseded: boolean;
}

export interface BotTurn {
  localId: string;
  role: 'user' | 'assistant';
  messageId?: string;
  requestId?: string;
  content: string;
  answers: AnswerSegment[];
  thinking: string;
  steps: BotStep[];
  tasks: CollaborationTask[];
  taskRevision: number;
  prompts: BotPrompt[];
  references: WkReference[];
  status: TurnStatus;
  error?: string;
  createdAt: number;
}

let seq = 0;
const localId = () => `bot-turn-${Date.now()}-${++seq}`;

const text = (value: unknown) => (typeof value === 'string' ? value : value == null ? '' : JSON.stringify(value));

const truncate = (value: string, limit = 2000) => (value.length > limit ? value.slice(0, limit) + '…' : value);

export const newUserTurn = (content: string): BotTurn => ({
  localId: localId(),
  role: 'user',
  content,
  answers: [],
  thinking: '',
  steps: [],
  tasks: [],
  taskRevision: -1,
  prompts: [],
  references: [],
  status: 'done',
  createdAt: Date.now()
});

export const newAssistantTurn = (): BotTurn => ({ ...newUserTurn(''), role: 'assistant', status: 'streaming' });

/** 当前展示的回答：工具调用之前的过渡文字不计入，与 WeKnora 保存的回答一致 */
export const answerText = (turn: BotTurn) =>
  turn.answers
    .filter((a) => !a.superseded)
    .map((a) => a.text)
    .join('');

export const isActive = (turn: BotTurn) => turn.status === 'streaming';

export const EMPTY_ANSWER_ERROR = '没有生成回答，可能是模型未配置或调用失败';

const isEmptyAnswer = (turn: BotTurn) =>
  !answerText(turn).trim() && !turn.thinking && !turn.steps.length && !turn.tasks.length && !turn.prompts.length;

const markDone = (turn: BotTurn) => {
  if (turn.error) {
    turn.status = 'error';
  } else if (isEmptyAnswer(turn)) {
    turn.status = 'error';
    turn.error = EMPTY_ANSWER_ERROR;
  } else {
    turn.status = 'done';
  }
};

export const taskForStep = (turn: BotTurn, step: BotStep) => turn.tasks.find((task) => task.name === step.taskName);

export const taskForPrompt = (turn: BotTurn, prompt: BotPrompt) => turn.tasks.find((task) => task.prompt_id === prompt.pendingId);

const supersedeAnswers = (turn: BotTurn) => turn.answers.forEach((a) => (a.superseded = true));

const addPrompt = (turn: BotTurn, prompt: BotPrompt) => {
  if (!prompt.pendingId || turn.prompts.some((p) => p.pendingId === prompt.pendingId)) return;
  turn.prompts.push(prompt);
};

/** 把一个事件应用到回答上；返回值表示事件是否改变了话题标题 */
export const applyEvent = (turn: BotTurn, event: WkStreamEvent): string | undefined => {
  const data = (event.data || {}) as Record<string, unknown>;
  if (event.assistant_message_id) turn.messageId = event.assistant_message_id;
  switch (event.response_type) {
    case 'agent_query':
      turn.requestId = event.id;
      break;
    case 'answer': {
      const key = text(data.event_id) || event.id || 'answer';
      let segment = turn.answers.find((a) => a.key === key);
      if (!segment) {
        segment = { key, text: '', superseded: false };
        turn.answers.push(segment);
      }
      if (data.replace === true) {
        segment.text = event.content || '';
        segment.superseded = false;
      } else {
        segment.text += event.content || '';
      }
      break;
    }
    case 'progress': {
      const key = text(data.event_id) || event.id;
      const segment = turn.answers.find((a) => a.key === key);
      if (segment) segment.superseded = true;
      break;
    }
    case 'thinking':
    case 'reflection':
      turn.thinking += event.content || '';
      break;
    case 'tool_call': {
      const name = text(data.tool_name);
      supersedeAnswers(turn);
      if (PLUMBING_TOOLS.has(name)) break;
      const args = (data.arguments || {}) as Record<string, unknown>;
      const id = text(data.tool_call_id) || event.id || localId();
      if (turn.steps.some((s) => s.id === id)) break;
      turn.steps.push({
        id,
        name,
        delegate: name === 'spawn_agent' || name === 'followup_task',
        taskName: text(args.task_name || args.target).replace(/^\/root\//, ''),
        agentId: text(args.agent_id),
        args: truncate(text(args.message) || JSON.stringify(args)),
        pending: true
      });
      break;
    }
    case 'tool_result': {
      const step = turn.steps.find((s) => s.id === text(data.tool_call_id));
      if (step) {
        step.pending = false;
        step.success = data.success !== false;
        step.result = truncate(event.content || text(data.error));
      }
      break;
    }
    case 'collaboration_status': {
      const revision = Number(data.revision);
      if (Array.isArray(data.tasks) && Number.isFinite(revision) && revision > turn.taskRevision) {
        turn.taskRevision = revision;
        turn.tasks = data.tasks as CollaborationTask[];
      }
      break;
    }
    case 'references':
      if (Array.isArray(data.references)) turn.references = data.references as WkReference[];
      break;
    case 'tool_approval_required':
      addPrompt(turn, {
        pendingId: text(data.pending_id),
        kind: 'tool_approval',
        description: text(data.description),
        toolName: text(data.mcp_tool_name) || text(data.service_name),
        args: truncate(text(data.args_json)),
        delegatedTask: text(data.delegated_task),
        resolved: false
      });
      break;
    case 'agent_prompt_required':
      if (data.kind === 'page_action') break;
      addPrompt(turn, {
        pendingId: text(data.pending_id),
        kind: text(data.kind) || 'ask_user',
        request: (data.request || {}) as AskUserRequest,
        delegatedTask: text(data.delegated_task),
        resolved: false
      });
      break;
    case 'tool_approval_resolved':
    case 'agent_prompt_resolved': {
      const prompt = turn.prompts.find((p) => p.pendingId === text(data.pending_id));
      if (prompt) prompt.resolved = true;
      break;
    }
    case 'run_suspended': {
      turn.status = 'awaiting';
      const prompt = turn.prompts.find((p) => p.pendingId === text(data.pending_id));
      if (prompt) prompt.suspended = true;
      break;
    }
    case 'run_resumed':
      turn.status = 'streaming';
      break;
    case 'error':
      turn.error = event.content || '回答出错';
      turn.status = 'error';
      break;
    case 'stop':
      turn.status = 'stopped';
      break;
    case 'complete':
      if (data.suspended) {
        turn.status = 'awaiting';
      } else if (turn.status === 'streaming' || turn.status === 'awaiting') {
        markDone(turn);
      }
      turn.steps.forEach((s) => (s.pending = false));
      break;
    case 'session_title':
      return event.content || undefined;
    default:
      break;
  }
  if (Array.isArray(event.knowledge_references) && event.knowledge_references.length) {
    turn.references = event.knowledge_references;
  }
  return undefined;
};

const promptFromHistory = (p: NonNullable<WkMessage['pending_prompt']>): BotPrompt => ({
  pendingId: p.id,
  kind: p.kind,
  delegatedTask: p.delegated_task,
  request: p.kind === 'ask_user' ? (p.request as AskUserRequest) : undefined,
  description: p.kind === 'tool_approval' ? text((p.request || {}).description) : undefined,
  toolName: p.kind === 'tool_approval' ? text((p.request || {}).mcp_tool_name || (p.request || {}).tool_name) : undefined,
  args: p.kind === 'tool_approval' ? truncate(text((p.request || {}).args_json || (p.request || {}).arguments)) : undefined,
  resolved: !['pending', 'suspended'].includes(p.status || 'pending'),
  suspended: p.status === 'suspended'
});

/** 由历史消息还原一轮对话 */
export const fromHistory = (message: WkMessage): BotTurn => {
  const created = message.created_at ? Date.parse(message.created_at) : Date.now();
  if (message.role !== 'assistant') {
    return { ...newUserTurn(message.content), messageId: message.id, createdAt: created };
  }
  const turn = newAssistantTurn();
  turn.messageId = message.id;
  turn.requestId = message.request_id;
  turn.createdAt = created;
  turn.answers = [{ key: 'history', text: message.content || '', superseded: false }];
  for (const step of message.agent_steps || []) {
    if (step.thought) turn.thinking += step.thought;
    for (const call of step.tool_calls || []) {
      if (PLUMBING_TOOLS.has(call.name)) continue;
      const args = call.args || {};
      turn.steps.push({
        id: call.id,
        name: call.name,
        delegate: call.name === 'spawn_agent' || call.name === 'followup_task',
        taskName: text(args.task_name || args.target).replace(/^\/root\//, ''),
        agentId: text(args.agent_id),
        args: truncate(text(args.message) || JSON.stringify(args)),
        result: truncate(text(call.result?.output || call.result?.error)),
        success: call.result?.success !== false,
        pending: false
      });
    }
  }
  if (message.collaboration_status?.tasks) {
    turn.tasks = message.collaboration_status.tasks;
    turn.taskRevision = message.collaboration_status.revision;
  }
  turn.references = message.knowledge_references || [];
  const prompts = [...(message.pending_prompt ? [message.pending_prompt] : []), ...(message.delegated_prompts || [])];
  prompts.forEach((p) => addPrompt(turn, promptFromHistory(p)));
  if (message.is_completed) {
    markDone(turn);
  } else if (message.run_state === 'awaiting_input') {
    turn.status = 'awaiting';
  } else {
    turn.status = 'streaming';
  }
  return turn;
};
