import request from '@/utils/request';
import * as auth from '@/utils/auth';
import { BotStreamError } from './chat';

const baseURL = import.meta.env.VITE_APP_BOT_API;

export interface CollabBotRef {
  botType: 1 | 2;
  targetId: number;
  alias?: string;
}

export interface CollabResolvedBot {
  botType: 1 | 2;
  targetId: number;
  botKey: string;
  name: string;
  alias?: string;
  roleName?: string;
  description?: string;
  avatar?: string;
  securityLevel: 'INTERNAL' | 'EXTERNAL';
  coordinatorAgentId?: string;
  available: boolean;
}

export interface CollabRoomVO {
  id: string;
  title: string;
  defaultMode: 'auto' | 'mention';
  allowPrivateBot: boolean;
  plannerConfigured: boolean;
  bots: CollabResolvedBot[];
  createdTime?: string;
  updatedTime?: string;
}

export interface CollabMessageVO {
  id: number;
  roomId: string;
  turnId: string;
  role: 'user' | 'meta' | 'bot';
  sourceBotType?: number;
  sourceBotId?: number;
  sourceBotName?: string;
  securityLevel: 'INTERNAL' | 'EXTERNAL';
  content: string;
  thinking?: string;
  quotedMsgIds?: string;
  subtasksJson?: string;
  referencesJson?: string;
  status: string;
  createdTime?: string;
}

export interface CollabStreamEvent {
  response_type:
    | 'plan'
    | 'subtask_start'
    | 'subtask_chunk'
    | 'subtask_done'
    | 'thinking'
    | 'answer'
    | 'references'
    | 'complete'
    | 'error';
  turn_id?: string;
  task_id?: string;
  bot_key?: string;
  bot_name?: string;
  bot_type?: number;
  security_level?: 'INTERNAL' | 'EXTERNAL';
  channel?: 'thinking' | 'answer';
  content?: string;
  status?: string;
  message_id?: number;
  error?: string;
  message?: string;
  done?: boolean;
  tasks?: { task_id: string; bot_key: string; bot_name: string; task_query: string }[];
  references?: { bot_name?: string; title: string; content?: string }[];
}

export interface CollabChatPayload {
  query: string;
  mode: 'auto' | 'mention';
  targets?: { botType: 1 | 2; targetId: number }[];
  quotedMessageIds?: number[];
  images?: { data: string }[];
  attachment_uploads?: { data: string; file_name: string; file_size: number }[];
  confirm_token?: string;
}

export const listCollabRooms = () => {
  return request<CollabRoomVO[]>({ baseURL, url: '/collab/rooms', method: 'get' });
};

export const createCollabRoom = (data: {
  title: string;
  defaultMode: 'auto' | 'mention';
  allowPrivateBot: boolean;
  bots: CollabBotRef[];
}) => {
  return request<CollabRoomVO>({ baseURL, url: '/collab/rooms', method: 'post', data });
};

export const updateCollabRoom = (
  roomId: string,
  data: { title?: string; defaultMode?: 'auto' | 'mention'; allowPrivateBot?: boolean }
) => {
  return request<CollabRoomVO>({ baseURL, url: `/collab/rooms/${roomId}`, method: 'put', data });
};

export const updateCollabRoomBots = (roomId: string, bots: CollabBotRef[]) => {
  return request<CollabRoomVO>({ baseURL, url: `/collab/rooms/${roomId}/bots`, method: 'put', data: { bots } });
};

export const deleteCollabRoom = (roomId: string) => {
  return request<unknown>({ baseURL, url: `/collab/rooms/${roomId}`, method: 'delete' });
};

export const listCollabMessages = (roomId: string, beforeId?: number, limit = 60) => {
  return request<CollabMessageVO[]>({
    baseURL,
    url: `/collab/rooms/${roomId}/messages`,
    method: 'get',
    params: { beforeId, limit }
  });
};

export const stopCollabTurn = (roomId: string, turnId: string) => {
  return request<unknown>({ baseURL, url: `/collab/rooms/${roomId}/stop`, method: 'post', data: { turnId } });
};

const currentToken = async (): Promise<string> => {
  const token = sessionStorage.getItem('accessToken') || '';
  if (token && !auth.isAccessTokenExpired(token)) {
    return token;
  }
  const tokens = await auth.refreshLogin();
  return tokens.accessToken;
};

export const streamCollabChat = async (
  roomId: string,
  body: CollabChatPayload,
  handlers: { onEvent: (ev: CollabStreamEvent) => void; signal?: AbortSignal },
  retried = false
): Promise<void> => {
  const token = await currentToken();
  const response = await fetch(`${baseURL}/collab/rooms/${roomId}/chat`, {
    method: 'POST',
    signal: handlers.signal,
    headers: {
      'Content-Type': 'application/json',
      accessToken: encodeURIComponent(token),
      Accept: 'text/event-stream, application/json'
    },
    body: JSON.stringify(body)
  });
  const type = response.headers.get('Content-Type') || '';
  if (!type.startsWith('text/event-stream')) {
    let result: { code?: number; message?: string; data?: unknown } = {};
    try {
      result = (await response.json()) as { code?: number; message?: string; data?: unknown };
    } catch {
      result = { code: response.status, message: '请求失败，请稍后重试' };
    }
    if (result.code === 401 && !retried) {
      await auth.refreshLogin();
      return streamCollabChat(roomId, body, handlers, true);
    }
    throw new BotStreamError(result.code ?? response.status, result.message || '请求失败', result.data);
  }
  if (!response.body) {
    throw new BotStreamError(500, '浏览器不支持流式响应');
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const dispatch = (block: string) => {
    const data = block
      .split('\n')
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).replace(/^ /, ''))
      .join('\n');
    if (!data) return;
    try {
      handlers.onEvent(JSON.parse(data) as CollabStreamEvent);
    } catch {
      // ignore malformed event
    }
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
    let idx = buffer.indexOf('\n\n');
    while (idx >= 0) {
      dispatch(buffer.slice(0, idx));
      buffer = buffer.slice(idx + 2);
      idx = buffer.indexOf('\n\n');
    }
  }
  buffer += decoder.decode();
  if (buffer.trim()) dispatch(buffer);
};
