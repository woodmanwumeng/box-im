import request from '@/utils/request';
import type { AdminOpLogVO, PlatformAdminVO } from './types';

const baseURL = import.meta.env.VITE_APP_BOT_API;

export interface BotMeVO {
  boximUserId: number;
  isPlatformAdmin: boolean;
}

/** 当前用户在 bot-platform 的身份与平台管理员标识 */
export const getBotMe = () => {
  return request<BotMeVO>({ baseURL, url: '/me', method: 'get' });
};

/** 平台管理员列表 */
export const listPlatformAdmins = () => {
  return request<PlatformAdminVO[]>({ baseURL, url: '/admin/platform-admins', method: 'get' });
};

/** 授予或撤销平台管理员 */
export const setPlatformAdmin = (userId: number, enabled: boolean, reason: string) => {
  return request<void>({ baseURL, url: `/admin/users/${userId}/platform-admin`, method: 'put', data: { enabled, reason } });
};

/** 平台管理员操作记录 */
export const listAdminOpLogs = (page: number, size: number) => {
  return request<AdminOpLogVO[]>({ baseURL, url: '/admin/op-logs', method: 'get', params: { page, size } });
};
