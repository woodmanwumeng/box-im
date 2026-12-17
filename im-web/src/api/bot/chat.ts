import request from '@/utils/request';
import * as auth from '@/utils/auth';
import { getEmbedToken, isEmbedMode, requestFreshEmbedToken } from '@/utils/embedAuth';
import type { AuditPage, AuditQuery, BotConversationSummary, BotTopic, WkItemResponse, WkListResponse, WkMessage, WkStreamEvent } from './chatTypes';

const baseURL = import.meta.env.VITE_APP_BOT_API;

const wk = (tenantId: number, path: string) => `/spaces/${tenantId}/wk/${path}`;

/** 各 Bot 最近话题，用于跨设备恢复会话列表 */
export const listBotConversations = () => {
  return request<BotConversationSummary[]>({ baseURL, url: '/conversations', method: 'get' });
};

export const listTopics = (tenantId: number, page = 1, pageSize = 30) => {
  return request<WkListResponse<BotTopic>>({
    baseURL,
    url: wk(tenantId, 'sessions'),
    method: 'get',
    params: { page, page_size: pageSize }
  });
};

export const createTopic = (tenantId: number, title = '') => {
  return request<WkItemResponse<BotTopic>>({ baseURL, url: wk(tenantId, 'sessions'), method: 'post', data: { title } });
};

export const renameTopic = (tenantId: number, sessionId: string, title: string) => {
  return request<WkItemResponse<BotTopic>>({ baseURL, url: wk(tenantId, `sessions/${sessionId}`), method: 'put', data: { title } });
};

export const deleteTopic = (tenantId: number, sessionId: string) => {
  return request<unknown>({ baseURL, url: wk(tenantId, `sessions/${sessionId}`), method: 'delete' });
};

export const loadTopicMessages = (tenantId: number, sessionId: string, limit = 50) => {
  return request<WkListResponse<WkMessage>>({
    baseURL,
    url: wk(tenantId, `messages/${sessionId}/load`),
    method: 'get',
    params: { limit }
  });
};

export const stopAnswer = (tenantId: number, sessionId: string, messageId: string) => {
  return request<unknown>({ baseURL, url: wk(tenantId, `sessions/${sessionId}/stop`), method: 'post', data: { message_id: messageId } });
};

/** 回答审批或智能体提问；resumed 表示挂起的回答已恢复，需要重新接入事件流 */
export const resolvePrompt = (tenantId: number, sessionId: string, promptId: string, kind: string, response: Record<string, unknown>) => {
  return request<{ resumed?: boolean }>({
    baseURL,
    url: wk(tenantId, `agent/prompts/${promptId}`),
    method: 'post',
    params: { session_id: sessionId },
    data: { kind, response }
  });
};

export const queryAudit = (params: AuditQuery) => {
  return request<AuditPage>({ baseURL, url: '/audit/messages', method: 'get', params });
};

export interface StreamHandlers {
  onEvent: (event: WkStreamEvent) => void;
  signal?: AbortSignal;
}

export interface RiskConfirmPayload {
  confirmToken: string;
  verdict?: string;
  reason?: string;
  hitPolicies?: string[];
  maskedText?: string;
}

export class BotStreamError extends Error {
  code: number;
  data?: unknown;

  constructor(code: number, message: string, data?: unknown) {
    super(message);
    this.code = code;
    this.data = data;
  }
}

const currentToken = async (): Promise<string> => {
  if (isEmbedMode()) {
    const token = getEmbedToken();
    if (token) {
      return token;
    }
    return requestFreshEmbedToken();
  }
  const token = sessionStorage.getItem('accessToken') || '';
  if (token && !auth.isAccessTokenExpired(token)) {
    return token;
  }
  const tokens = await auth.refreshLogin();
  return tokens.accessToken;
};

const openStream = async (url: string, init: RequestInit, handlers: StreamHandlers, retried = false): Promise<void> => {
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
      if (isEmbedMode()) {
        await requestFreshEmbedToken();
      } else {
        await auth.refreshLogin();
      }
      return openStream(url, init, handlers, true);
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

/** 发送消息并读取回答事件流 */
export const streamChat = (
  tenantId: number,
  sessionId: string,
  body: {
    query: string;
    attachment_ids?: string[];
    images?: { data: string }[];
    attachment_uploads?: { data: string; file_name: string; file_size: number }[];
    confirm_token?: string;
  },
  handlers: StreamHandlers
) => {
  return openStream(
    wk(tenantId, `agent-chat/${sessionId}`),
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
    handlers
  );
};

/** 接入进行中的回答；resumePendingId 用于审批后恢复的回答 */
export const continueStream = (
  tenantId: number,
  sessionId: string,
  messageId: string,
  resumePendingId: string | undefined,
  handlers: StreamHandlers
) => {
  const params = new URLSearchParams({ message_id: messageId });
  if (resumePendingId) params.set('resume_pending_id', resumePendingId);
  return openStream(wk(tenantId, `sessions/continue-stream/${sessionId}?${params.toString()}`), { method: 'GET' }, handlers);
};
