/** 平台管理相关类型（对齐 im-platform AdminController） */

export interface PlatformAdminVO {
  id: number;
  userName: string;
  nickName: string;
  headImage?: string;
}

export type AdminOpAction = 'grant_platform_admin' | 'revoke_platform_admin';

export interface AdminOpLogVO {
  id: number;
  operatorId: number;
  operatorName: string;
  targetUserId: number;
  targetUserName: string;
  action: AdminOpAction;
  reason: string;
  createdTime: string | number;
}
