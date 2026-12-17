const BOT_API_BASE = (import.meta.env.VITE_APP_BOT_API || '/bot/api').replace(/\/+$/, '');

export const EMBED_MSG_READY = 'synlink:embed:ready';
export const EMBED_MSG_AUTH = 'synlink:embed:auth';
export const EMBED_MSG_TOKEN_EXPIRED = 'synlink:embed:token-expired';
export const EMBED_MSG_THEME = 'synlink:embed:theme';
export const EMBED_MSG_PREFILL = 'synlink:embed:prefill';

export interface EmbedAuthPayload {
  accessToken: string;
  theme?: 'light' | 'dark';
  prefill?: string;
}

export interface EmbedHandlers {
  onAuth: (payload: EmbedAuthPayload) => void;
  onTheme?: (theme: 'light' | 'dark') => void;
  onPrefill?: (query: string) => void;
  onSessionExpired?: () => void;
}

let embedActive = false;
let embedToken = '';
let hostOrigin = '';
let pendingRefresh: Promise<string> | null = null;
let resolveRefresh: ((token: string) => void) | null = null;
let rejectRefresh: ((err: Error) => void) | null = null;
let expiredCallback: (() => void) | undefined;

const parseAllowedOrigins = (): string[] => {
  const raw = (import.meta.env.VITE_APP_EMBED_ALLOWED_ORIGINS as string | undefined) || '';
  const list = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!list.includes(window.location.origin)) {
    list.push(window.location.origin);
  }
  return list;
};

export const isEmbedMode = () => embedActive;

export const getEmbedToken = () => embedToken;

export const setEmbedMode = (active: boolean) => {
  embedActive = active;
  if (!active) {
    embedToken = '';
    hostOrigin = '';
    expiredCallback = undefined;
  }
};

export const setEmbedToken = (token: string) => {
  embedToken = token;
  if (resolveRefresh && token) {
    const resolve = resolveRefresh;
    resolveRefresh = null;
    rejectRefresh = null;
    pendingRefresh = null;
    resolve(token);
  }
};

export const isOriginAllowed = (origin: string): boolean => {
  if (!origin) return false;
  return parseAllowedOrigins().includes(origin);
};

export const redeemEmbedCode = async (code: string): Promise<string> => {
  const res = await fetch(`${BOT_API_BASE}/auth/redeem`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code })
  });
  const body = (await res.json()) as { code?: number; message?: string; data?: { accessToken?: string } };
  if (body.code !== 200 || !body.data?.accessToken) {
    throw new Error(body.message || '授权码无效或已过期');
  }
  setEmbedToken(body.data.accessToken);
  return body.data.accessToken;
};

/**
 * 嵌入模式下收到 401 时向宿主父窗口申请新令牌（并发调用合并为一次请求）。
 * 新窗口模式无法向父窗口续期，直接触发过期回调。
 */
export const requestFreshEmbedToken = (): Promise<string> => {
  if (window.parent === window || !hostOrigin) {
    expiredCallback?.();
    return Promise.reject(new Error('会话已过期，请从业务系统重新打开'));
  }
  if (pendingRefresh) {
    return pendingRefresh;
  }
  pendingRefresh = new Promise<string>((resolve, reject) => {
    resolveRefresh = resolve;
    rejectRefresh = reject;
    window.parent.postMessage({ type: EMBED_MSG_TOKEN_EXPIRED }, hostOrigin);
    setTimeout(() => {
      if (rejectRefresh) {
        const rej = rejectRefresh;
        resolveRefresh = null;
        rejectRefresh = null;
        pendingRefresh = null;
        expiredCallback?.();
        rej(new Error('令牌续期超时，请刷新业务页面'));
      }
    }, 10_000);
  });
  return pendingRefresh;
};

export const startEmbedHandshake = (tenantId: number, handlers: EmbedHandlers): (() => void) => {
  expiredCallback = handlers.onSessionExpired;
  const onMessage = (event: MessageEvent) => {
    if (!isOriginAllowed(event.origin)) {
      return;
    }
    const data = event.data as Record<string, unknown> | null;
    if (!data || typeof data.type !== 'string') {
      return;
    }
    if (data.type === EMBED_MSG_AUTH && typeof data.accessToken === 'string' && data.accessToken.trim()) {
      hostOrigin = event.origin;
      const theme = data.theme === 'dark' || data.theme === 'light' ? data.theme : undefined;
      const prefill = typeof data.prefill === 'string' ? data.prefill : undefined;
      setEmbedToken(data.accessToken.trim());
      handlers.onAuth({ accessToken: data.accessToken.trim(), theme, prefill });
      return;
    }
    if (data.type === EMBED_MSG_THEME && (data.theme === 'dark' || data.theme === 'light')) {
      handlers.onTheme?.(data.theme);
      return;
    }
    if (data.type === EMBED_MSG_PREFILL && typeof data.query === 'string') {
      handlers.onPrefill?.(data.query);
    }
  };
  window.addEventListener('message', onMessage);
  if (window.parent !== window) {
    // 通知父窗口嵌入页已就绪；父窗口校验 event.origin 后回传 synlink:embed:auth
    window.parent.postMessage({ type: EMBED_MSG_READY, tenantId }, '*');
  }
  return () => {
    window.removeEventListener('message', onMessage);
    expiredCallback = undefined;
  };
};
