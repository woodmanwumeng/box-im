import request from '@/utils/request';
import * as auth from '@/utils/auth';
import { BotStreamError, type StreamHandlers } from './chat';
import type { WkStreamEvent } from './chatTypes';

const baseURL = import.meta.env.VITE_APP_BOT_API;

export interface PrivateBotVO {
  id: number;
  name: string;
  avatar?: string;
  baseUrl: string;
  modelName: string;
  apiKeyMask: string;
  systemPrompt?: string;
  temperature: number;
  status: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreatePrivateBotPayload {
  name: string;
  avatar?: string;
  baseUrl: string;
  modelName: string;
  apiKey: string;
  systemPrompt?: string;
  temperature?: number;
}

export interface UpdatePrivateBotPayload {
  name?: string;
  avatar?: string;
  baseUrl?: string;
  modelName?: string;
  apiKey?: string;
  systemPrompt?: string;
  temperature?: number;
}

export interface PrivateBotTestResult {
  ok: boolean;
  latencyMs: number;
  message: string;
}

export interface PrivateSessionVO {
  id: string;
  botId: number;
  title: string;
  createdTime?: string;
  updatedTime?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PrivateMessageVO {
  id: number;
  sessionId: string;
  role: 'user' | 'assistant';
  content: string;
  thinking?: string;
  createdAt?: string;
}

export const listPrivateBots = () => {
  return request<PrivateBotVO[]>({ baseURL, url: '/private-bots', method: 'get' });
};

export const createPrivateBot = (data: CreatePrivateBotPayload) => {
  return request<PrivateBotVO>({ baseURL, url: '/private-bots', method: 'post', data });
};

export const updatePrivateBot = (botId: number, data: UpdatePrivateBotPayload) => {
  return request<PrivateBotVO>({ baseURL, url: `/private-bots/${botId}`, method: 'put', data });
};

export const deletePrivateBot = (botId: number) => {
  return request<unknown>({ baseURL, url: `/private-bots/${botId}`, method: 'delete' });
};

export const testPrivateBot = (botId: number) => {
  return request<PrivateBotTestResult>({ baseURL, url: `/private-bots/${botId}/test`, method: 'post' });
};

export const listPrivateSessions = (botId: number) => {
  return request<PrivateSessionVO[]>({ baseURL, url: `/private-bots/${botId}/sessions`, method: 'get' });
};

export const createPrivateSession = (botId: number, title = '') => {
  return request<PrivateSessionVO>({ baseURL, url: `/private-bots/${botId}/sessions`, method: 'post', data: { title } });
};

export const renamePrivateSession = (botId: number, sessionId: string, title: string) => {
  return request<PrivateSessionVO>({ baseURL, url: `/private-bots/${botId}/sessions/${sessionId}`, method: 'put', data: { title } });
};

export const deletePrivateSession = (botId: number, sessionId: string) => {
  return request<unknown>({ baseURL, url: `/private-bots/${botId}/sessions/${sessionId}`, method: 'delete' });
};

export const listPrivateMessages = (botId: number, sessionId: string) => {
  return request<PrivateMessageVO[]>({ baseURL, url: `/private-bots/${botId}/sessions/${sessionId}/messages`, method: 'get' });
};

const currentToken = async (): Promise<string> => {
  const token = sessionStorage.getItem('accessToken') || '';
  if (token && !auth.isAccessTokenExpired(token)) {
    return token;
  }
  const tokens = await auth.refreshLogin();
  return tokens.accessToken;
};

const openPrivateStream = async (url: string, init: RequestInit, handlers: StreamHandlers, retried = false): Promise<void> => {
  const token = await currentToken();
  const response = await fetch(baseURL + url, {
    ...init,
    signal: handlers.signal,
    headers: { ...(init.headers || {}), accessToken: encodeURIComponent(token), Accept: 'text/event-stream, application/json' }
  });
  const type = response.headers.get('Content-Type') || '';
  if (!type.startsWith('text/event-stream')) {
    let result: { code?: number; message?: string; data?: unknown } = {};
    try {
      result = (await response.json()) as { code?: number; message?: string; data?: unknown };
    } catch {
      result = { code: response.status, message: '服务器出了点小差，请稍后再试' };
    }
    if (result.code === 401 && !retried) {
      await auth.refreshLogin();
      return openPrivateStream(url, init, handlers, true);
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
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).replace(/^ /, ''))
      .join('\n');
    if (!data) return;
    try {
      handlers.onEvent(JSON.parse(data) as WkStreamEvent);
    } catch {
      // 忽略无法解析的事件
    }
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
    let index = buffer.indexOf('\n\n');
    while (index >= 0) {
      dispatch(buffer.slice(0, index));
      buffer = buffer.slice(index + 2);
      index = buffer.indexOf('\n\n');
    }
  }
  buffer += decoder.decode();
  if (buffer.trim()) dispatch(buffer);
};

export const streamPrivateChat = (
  botId: number,
  sessionId: string,
  body: {
    query: string;
    images?: { data: string }[];
    attachment_uploads?: { data: string; file_name: string; file_size: number }[];
    confirm_token?: string;
  },
  handlers: StreamHandlers
) => {
  return openPrivateStream(
    `/private-bots/${botId}/chat/${sessionId}`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
    handlers
  );
};
