/** Bot 与空间相关类型（对齐 bot-platform SpaceController） */

export type SpaceRole = 'owner' | 'admin' | 'contributor' | 'viewer';

export interface BotVO {
  tenantId: number;
  handle: string;
  displayName: string;
  roleName: string;
  avatar?: string;
  sort: number;
  role: SpaceRole;
  coordinatorAgentId: string;
  description?: string;
}

export interface SpaceVO {
  tenantId: number;
  name: string;
  description?: string;
  handle: string;
  displayName: string;
  roleName: string;
  avatar?: string;
  sort: number;
  enabled: boolean;
  coordinatorAgentId: string;
  memberCount: number;
  createdAt?: string;
}

export interface CreateSpaceDTO {
  handle: string;
  displayName: string;
  roleName: string;
  description?: string;
  avatar?: string;
  sort?: number;
}

export interface SpaceMemberVO {
  boximUserId?: number;
  weknoraUserId: string;
  userName?: string;
  nickName?: string;
  headImage?: string;
  role: SpaceRole;
  joinedAt?: string;
}

export interface AddMemberItem {
  boximUserId: number;
  role?: SpaceRole;
}

export interface AddMemberResult {
  boximUserId: number;
  success: boolean;
  role: SpaceRole;
  message?: string;
}

export interface BotProfileVO {
  tenantId: number;
  handle: string;
  displayName: string;
  roleName: string;
  avatar?: string;
  enabled: boolean;
  sort: number;
  coordinatorAgentId: string;
}

export interface UpdateBotProfileDTO {
  handle?: string;
  displayName?: string;
  roleName?: string;
  avatar?: string;
  enabled?: boolean;
  sort?: number;
}

export type DelegationMode = 'all' | 'allowlist';

export interface DelegateCandidateVO {
  agentId: string;
  name: string;
  description?: string;
  shared?: boolean;
  sourceName?: string;
}

export interface ModelOptionVO {
  id: string;
  name: string;
  builtin: boolean;
}

export interface CoordinatorVO {
  agentId: string;
  name: string;
  description?: string;
  instructions?: string;
  mode: DelegationMode;
  agentIds: string[];
  allowTemporaryWorkers: boolean;
  protectedAgent: boolean;
  candidates: DelegateCandidateVO[];
  modelId?: string;
  models: ModelOptionVO[];
}

export interface UpdateCoordinatorDTO {
  description?: string;
  instructions?: string;
  mode?: DelegationMode;
  agentIds?: string[];
  allowTemporaryWorkers?: boolean;
  protectedAgent?: boolean;
  modelId?: string;
}

/** WeKnora 嵌入页 */
export type EmbeddedPage = 'knowledge-bases' | 'agents' | 'toolbox';
