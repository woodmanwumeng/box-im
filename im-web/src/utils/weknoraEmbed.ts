import { ssoBinding, ssoTicket } from '@/api/bot';
import type { EmbeddedPage } from '@/api/bot/types';

/** WeKnora 前端根路径，与 im-web 同源 */
export const WEKNORA_BASE = (import.meta.env.VITE_APP_WEKNORA_BASE || '/weknora').replace(/\/+$/, '');

/** 嵌入页接收主题的 postMessage 类型，与 WeKnora frontend/src/utils/embedded.ts 一致 */
export const EMBED_THEME_MESSAGE = 'synlink:theme';

const WEKNORA_KEY_PREFIX = 'weknora_';

export const embeddedPath = (tenantId: number, page: EmbeddedPage) => `/embedded/${tenantId}/${page}`;

/**
 * 同源的 WeKnora 会话（localStorage.weknora_token）是否属于当前 box-im 用户。
 * 换过账号或令牌失效时返回 false，由调用方重新 SSO。
 */
const sessionMatches = async (): Promise<boolean> => {
  const token = localStorage.getItem('weknora_token');
  if (!token) {
    return false;
  }
  try {
    const [binding, me] = await Promise.all([
      ssoBinding(),
      fetch(`${WEKNORA_BASE}/api/v1/auth/me`, { headers: { Authorization: `Bearer ${token}` } })
    ]);
    if (!me.ok) {
      return false;
    }
    const body = (await me.json()) as { data?: { user?: { id?: string } } };
    return !!binding.weknoraUserId && body.data?.user?.id === binding.weknoraUserId;
  } catch {
    return false;
  }
};

/** 嵌入页地址：会话一致时直接打开，否则走 bot-platform 签发的 SSO 地址 */
export const embeddedFrameUrl = async (tenantId: number, page: EmbeddedPage): Promise<string> => {
  const redirect = embeddedPath(tenantId, page);
  if (await sessionMatches()) {
    return `${WEKNORA_BASE}${redirect}`;
  }
  const { url } = await ssoTicket(redirect);
  return url;
};

/** 退出 box-im 时清掉同源 WeKnora 前端保存的令牌与偏好 */
export const clearWeknoraSession = () => {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(WEKNORA_KEY_PREFIX)) {
      keys.push(key);
    }
  }
  keys.forEach((key) => localStorage.removeItem(key));
};
