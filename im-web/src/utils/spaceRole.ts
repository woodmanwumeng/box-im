import type { SpaceRole } from '@/api/bot/types';

/** 空间角色的中文名称 */
export const SPACE_ROLE_LABELS: Record<SpaceRole, string> = {
  owner: '所有者',
  admin: '管理员',
  contributor: '贡献者',
  viewer: '查看者'
};

export const SPACE_ROLE_OPTIONS = (Object.keys(SPACE_ROLE_LABELS) as SpaceRole[]).map((value) => ({
  value,
  label: SPACE_ROLE_LABELS[value]
}));
