import request from '@/utils/request';
import type { AdminOpLogVO, PlatformAdminVO } from './types';

/** 平台管理员列表 */
export const listPlatformAdmins = () => {
  return request<PlatformAdminVO[]>({ url: '/admin/platform-admins', method: 'get' });
};

/** 授予或撤销平台管理员 */
export const setPlatformAdmin = (userId: number, enabled: boolean, reason: string) => {
  return request<void>({ url: `/admin/users/${userId}/platform-admin`, method: 'put', data: { enabled, reason } });
};

/** 平台管理员操作记录 */
export const listAdminOpLogs = (page: number, size: number) => {
  return request<AdminOpLogVO[]>({ url: '/admin/op-logs', method: 'get', params: { page, size } });
};
