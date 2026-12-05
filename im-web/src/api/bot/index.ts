import request from '@/utils/request';
import type {
  AddMemberItem,
  AddMemberResult,
  BotProfileVO,
  BotVO,
  CoordinatorVO,
  CreateSpaceDTO,
  SpaceMemberVO,
  SpaceRole,
  SpaceVO,
  UpdateBotProfileDTO,
  UpdateCoordinatorDTO
} from './types';

const baseURL = import.meta.env.VITE_APP_BOT_API;

/** 当前用户的 Bot 列表 */
export const listBots = () => {
  return request<BotVO[]>({ baseURL, url: '/bots', method: 'get' });
};

/** 空间列表（平台管理员） */
export const listSpaces = () => {
  return request<SpaceVO[]>({ baseURL, url: '/spaces', method: 'get' });
};

/** 创建空间（平台管理员） */
export const createSpace = (data: CreateSpaceDTO) => {
  return request<SpaceVO>({ baseURL, url: '/spaces', method: 'post', data });
};

/** 删除空间（平台管理员） */
export const deleteSpace = (tenantId: number) => {
  return request<void>({ baseURL, url: `/spaces/${tenantId}`, method: 'delete' });
};

/** 校验 Bot 用户名是否可用 */
export const checkHandle = (handle: string) => {
  return request<{ available: boolean }>({ baseURL, url: '/spaces/handle-check', method: 'get', params: { handle } });
};

/** 空间成员列表 */
export const listSpaceMembers = (tenantId: number) => {
  return request<SpaceMemberVO[]>({ baseURL, url: `/spaces/${tenantId}/members`, method: 'get' });
};

/** 批量添加空间成员，逐条返回结果 */
export const addSpaceMembers = (tenantId: number, members: AddMemberItem[]) => {
  return request<AddMemberResult[]>({ baseURL, url: `/spaces/${tenantId}/members`, method: 'post', data: { members } });
};

/** 修改空间成员角色 */
export const updateSpaceMemberRole = (tenantId: number, boximUserId: number, role: SpaceRole) => {
  return request<void>({ baseURL, url: `/spaces/${tenantId}/members/${boximUserId}`, method: 'put', data: { role } });
};

/** 移除空间成员 */
export const removeSpaceMember = (tenantId: number, boximUserId: number) => {
  return request<void>({ baseURL, url: `/spaces/${tenantId}/members/${boximUserId}`, method: 'delete' });
};

/** Bot 资料（平台管理员、空间 Admin） */
export const getBotProfile = (tenantId: number) => {
  return request<BotProfileVO>({ baseURL, url: `/spaces/${tenantId}/bot-profile`, method: 'get' });
};

export const updateBotProfile = (tenantId: number, data: UpdateBotProfileDTO) => {
  return request<BotProfileVO>({ baseURL, url: `/spaces/${tenantId}/bot-profile`, method: 'put', data });
};

/** 协调智能体与委派配置（平台管理员、空间 Admin） */
export const getCoordinator = (tenantId: number) => {
  return request<CoordinatorVO>({ baseURL, url: `/spaces/${tenantId}/coordinator`, method: 'get' });
};

export const updateCoordinator = (tenantId: number, data: UpdateCoordinatorDTO) => {
  return request<CoordinatorVO>({ baseURL, url: `/spaces/${tenantId}/coordinator`, method: 'put', data });
};

/** WeKnora 嵌入页的 SSO 地址；redirect 只能是 /embedded/{tenantId}/{page} */
export const ssoTicket = (redirect?: string) => {
  return request<{ url: string }>({ baseURL, url: '/sso/ticket', method: 'post', data: redirect ? { redirect } : {} });
};

/** 当前用户对应的 WeKnora userId */
export const ssoBinding = () => {
  return request<{ weknoraUserId: string }>({ baseURL, url: '/sso/binding', method: 'get' });
};

/** 退出时吊销 bot-platform 缓存的 WeKnora 会话 */
export const botLogout = () => {
  return request<void>({ baseURL, url: '/sso/logout', method: 'post' });
};
