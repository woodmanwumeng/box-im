<template>
  <el-drawer :model-value="modelValue" :title="title" size="640px" @update:model-value="emit('update:modelValue', $event)" @open="onOpen">
    <div class="add-bar">
      <el-select
        v-model="selectedIds"
        multiple
        filterable
        remote
        reserve-keyword
        :placeholder="'输入昵称或用户名搜索用户'"
        :remote-method="onSearchUser"
        :loading="searching"
        class="user-select">
        <el-option
          v-for="user in candidates"
          :key="user.id"
          :label="`${user.nickName}（${user.userName}）`"
          :value="user.id"
          :disabled="memberIds.has(user.id)">
          <span>{{ user.nickName }}（{{ user.userName }}）</span>
          <span v-if="memberIds.has(user.id)" class="candidate-tag">{{ '已是成员' }}</span>
        </el-option>
      </el-select>
      <el-select v-model="newRole" class="role-select">
        <el-option v-for="option in SPACE_ROLE_OPTIONS" :key="option.value" :label="option.label" :value="option.value" />
      </el-select>
      <el-button type="primary" :loading="adding" :disabled="!selectedIds.length" @click="onAdd">{{ '添加' }}</el-button>
    </div>

    <el-table v-loading="loading" :data="members" row-key="weknoraUserId">
      <el-table-column :label="'头像'" width="70">
        <template #default="{ row }">
          <HeadImage :id="row.boximUserId ?? 0" :name="row.nickName" :size="32" :url="row.headImage || undefined" />
        </template>
      </el-table-column>
      <el-table-column prop="nickName" :label="'昵称'" min-width="120" show-overflow-tooltip />
      <el-table-column prop="userName" :label="'用户名'" min-width="120" show-overflow-tooltip />
      <el-table-column :label="'角色'" width="130">
        <template #default="{ row }">
          <el-select v-if="row.boximUserId" :model-value="row.role" size="small" @update:model-value="(role: SpaceRole) => onChangeRole(row, role)">
            <el-option v-for="option in SPACE_ROLE_OPTIONS" :key="option.value" :label="option.label" :value="option.value" />
          </el-select>
          <span v-else>{{ SPACE_ROLE_LABELS[row.role as SpaceRole] ?? row.role }}</span>
        </template>
      </el-table-column>
      <el-table-column :label="'操作'" width="80">
        <template #default="{ row }">
          <el-button v-if="row.boximUserId" type="danger" link @click="onRemove(row)">{{ '移除' }}</el-button>
        </template>
      </el-table-column>
    </el-table>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, ref, type PropType } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import HeadImage from '@/components/common/HeadImage.vue';
import { addSpaceMembers, listSpaceMembers, removeSpaceMember, updateSpaceMemberRole } from '@/api/bot';
import type { SpaceMemberVO, SpaceRole, SpaceVO } from '@/api/bot/types';
import { searchUser } from '@/api/user';
import type { UserVO } from '@/api/user/types';
import { SPACE_ROLE_LABELS, SPACE_ROLE_OPTIONS } from '@/utils/spaceRole';

const props = defineProps({
  modelValue: {
    type: Boolean,
    default: false
  },
  space: {
    type: Object as PropType<SpaceVO>
  }
});

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void;
  (e: 'changed'): void;
}>();

const members = ref<SpaceMemberVO[]>([]);
const loading = ref(false);
const candidates = ref<UserVO[]>([]);
const searching = ref(false);
const selectedIds = ref<number[]>([]);
const newRole = ref<SpaceRole>('contributor');
const adding = ref(false);
let searchSeq = 0;

const title = computed(() => `成员 · ${props.space?.displayName ?? ''}`);
const memberIds = computed(() => new Set(members.value.map((m) => m.boximUserId).filter((id): id is number => !!id)));

const loadMembers = async () => {
  if (!props.space) {
    return;
  }
  loading.value = true;
  try {
    members.value = await listSpaceMembers(props.space.tenantId);
  } finally {
    loading.value = false;
  }
};

const onOpen = () => {
  members.value = [];
  candidates.value = [];
  selectedIds.value = [];
  newRole.value = 'contributor';
  void loadMembers();
};

const onSearchUser = async (keyword: string) => {
  const name = keyword.trim();
  if (!name) {
    candidates.value = [];
    return;
  }
  const seq = ++searchSeq;
  searching.value = true;
  try {
    const users = await searchUser(name);
    if (seq === searchSeq) {
      candidates.value = users;
    }
  } finally {
    if (seq === searchSeq) {
      searching.value = false;
    }
  }
};

const onAdd = async () => {
  if (!props.space || !selectedIds.value.length) {
    return;
  }
  adding.value = true;
  try {
    const results = await addSpaceMembers(
      props.space.tenantId,
      selectedIds.value.map((boximUserId) => ({ boximUserId, role: newRole.value }))
    );
    const failed = results.filter((r) => !r.success);
    const added = results.length - failed.length;
    if (failed.length) {
      const names = new Map(candidates.value.map((u) => [u.id, u.nickName]));
      const detail = failed.map((r) => `${names.get(r.boximUserId) ?? r.boximUserId}：${r.message ?? '失败'}`).join('；');
      ElMessage.warning(`已添加 ${added} 人，${failed.length} 人失败。${detail}`);
    } else {
      ElMessage.success(`已添加 ${added} 人`);
    }
    selectedIds.value = [];
    await loadMembers();
    emit('changed');
  } catch {
    // 错误提示由请求拦截器显示
  } finally {
    adding.value = false;
  }
};

const onChangeRole = async (member: SpaceMemberVO, role: SpaceRole) => {
  if (!props.space || !member.boximUserId || role === member.role) {
    return;
  }
  try {
    await updateSpaceMemberRole(props.space.tenantId, member.boximUserId, role);
    member.role = role;
    ElMessage.success('角色已更新');
  } catch {
    // 错误提示由请求拦截器显示
  }
};

const onRemove = async (member: SpaceMemberVO) => {
  if (!props.space || !member.boximUserId) {
    return;
  }
  try {
    await ElMessageBox.confirm(`确定将 “${member.nickName}” 移出空间吗？`, '移除成员', {
      confirmButtonText: '移除',
      cancelButtonText: '取消',
      type: 'warning'
    });
  } catch {
    return;
  }
  await removeSpaceMember(props.space.tenantId, member.boximUserId);
  ElMessage.success('已移除');
  await loadMembers();
  emit('changed');
};
</script>

<style lang="scss" scoped>
.add-bar {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;

  .user-select {
    flex: 1;
  }

  .role-select {
    width: 110px;
  }
}

.candidate-tag {
  margin-left: 8px;
  color: #999;
  font-size: var(--im-font-size-smaller);
}
</style>
