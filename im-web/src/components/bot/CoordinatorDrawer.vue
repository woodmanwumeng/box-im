<template>
  <el-drawer
    :model-value="modelValue"
    :title="`委派配置 - ${name}`"
    size="600px"
    @update:model-value="emit('update:modelValue', $event)"
    @open="onOpen">
    <el-form v-loading="loading" :model="form" label-width="120px" @submit.prevent>
      <el-form-item :label="'协调智能体'">
        <span>{{ coordinator?.name || '-' }}</span>
      </el-form-item>
      <el-form-item :label="'简介'">
        <el-input v-model="form.description" type="textarea" :rows="2" maxlength="500" show-word-limit />
      </el-form-item>
      <el-form-item :label="'追加说明'">
        <el-input
          v-model="form.instructions"
          type="textarea"
          :rows="5"
          maxlength="4000"
          show-word-limit
          :placeholder="'追加到协调智能体的系统提示词，如分派偏好、回答口径'" />
      </el-form-item>
      <el-form-item :label="'委派方式'">
        <el-radio-group v-model="form.mode">
          <el-radio value="all">{{ '全部智能体（含共享）' }}</el-radio>
          <el-radio value="allowlist">{{ '仅白名单' }}</el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item v-if="form.mode === 'allowlist'" :label="'白名单'">
        <el-select v-model="form.agentIds" multiple filterable :placeholder="'选择可被委派的智能体'" class="full">
          <el-option v-for="agent in coordinator?.candidates || []" :key="agent.agentId" :label="candidateLabel(agent)" :value="agent.agentId">
            <span>{{ candidateLabel(agent) }}</span>
            <span v-if="agent.description" class="option-desc">{{ agent.description }}</span>
          </el-option>
        </el-select>
      </el-form-item>
      <el-form-item v-else :label="'可委派'">
        <span v-if="coordinator?.candidates.length" class="muted">{{ coordinator.candidates.map(candidateLabel).join('、') }}</span>
        <span v-else class="muted">{{ '空间内还没有其他智能体，可在“管理空间 → 智能体”中创建' }}</span>
      </el-form-item>
      <el-form-item :label="'临时工作者'">
        <el-switch v-model="form.allowTemporaryWorkers" :disabled="!userStore.isPlatformAdmin" />
        <span class="hint">{{ userStore.isPlatformAdmin ? '允许协调智能体临时创建通用子任务' : '仅平台管理员可修改' }}</span>
      </el-form-item>
      <el-form-item :label="'模型'">
        <el-select v-model="form.modelId" clearable :placeholder="'使用空间默认模型'" class="full">
          <el-option v-for="model in coordinator?.models || []" :key="model.id" :label="model.name" :value="model.id" />
        </el-select>
      </el-form-item>
      <el-form-item v-if="userStore.isPlatformAdmin" :label="'受保护'">
        <el-switch v-model="form.protectedAgent" />
        <span class="hint">{{ '受保护时空间内不能删除协调智能体或切换其运行模式' }}</span>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="emit('update:modelValue', false)">{{ '取消' }}</el-button>
      <el-button type="primary" :loading="saving" :disabled="loading || !coordinator" @click="onSave">{{ '保存' }}</el-button>
    </template>
  </el-drawer>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { getCoordinator, updateCoordinator } from '@/api/bot';
import type { CoordinatorVO, DelegateCandidateVO, DelegationMode, UpdateCoordinatorDTO } from '@/api/bot/types';
import { useUserStore } from '@/stores/user';

const props = defineProps<{ modelValue: boolean; tenantId?: number; name?: string }>();

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void;
}>();

const userStore = useUserStore();
const coordinator = ref<CoordinatorVO>();

const candidateLabel = (agent: DelegateCandidateVO) =>
  agent.shared ? `${agent.name}（共享${agent.sourceName ? '·' + agent.sourceName : ''}）` : agent.name;
const loading = ref(false);
const saving = ref(false);
const form = reactive<{
  description: string;
  instructions: string;
  mode: DelegationMode;
  agentIds: string[];
  allowTemporaryWorkers: boolean;
  protectedAgent: boolean;
  modelId: string;
}>({
  description: '',
  instructions: '',
  mode: 'all',
  agentIds: [],
  allowTemporaryWorkers: false,
  protectedAgent: true,
  modelId: ''
});

const onOpen = async () => {
  if (!props.tenantId) {
    return;
  }
  loading.value = true;
  coordinator.value = undefined;
  try {
    const c = await getCoordinator(props.tenantId);
    coordinator.value = c;
    Object.assign(form, {
      description: c.description || '',
      instructions: c.instructions || '',
      mode: c.mode,
      agentIds: [...(c.agentIds || [])],
      allowTemporaryWorkers: c.allowTemporaryWorkers,
      protectedAgent: c.protectedAgent,
      modelId: c.modelId || ''
    });
  } catch {
    emit('update:modelValue', false);
  } finally {
    loading.value = false;
  }
};

const onSave = async () => {
  if (!props.tenantId) {
    return;
  }
  if (form.mode === 'allowlist' && !form.agentIds.length) {
    ElMessage.warning('白名单模式至少选择一个智能体');
    return;
  }
  const data: UpdateCoordinatorDTO = {
    description: form.description.trim(),
    instructions: form.instructions.trim(),
    mode: form.mode,
    agentIds: form.mode === 'allowlist' ? form.agentIds : [],
    allowTemporaryWorkers: form.allowTemporaryWorkers,
    modelId: form.modelId
  };
  if (userStore.isPlatformAdmin) {
    data.protectedAgent = form.protectedAgent;
  }
  saving.value = true;
  try {
    coordinator.value = await updateCoordinator(props.tenantId, data);
    ElMessage.success('委派配置已保存');
    emit('update:modelValue', false);
  } catch {
    // 错误提示由请求拦截器显示
  } finally {
    saving.value = false;
  }
};
</script>

<style lang="scss" scoped>
.full {
  width: 100%;
}

.hint {
  margin-left: 12px;
  color: var(--im-text-color-light);
  font-size: var(--im-font-size-small);
}

.muted {
  color: var(--im-text-color-light);
}

.option-desc {
  margin-left: 8px;
  color: var(--im-text-color-light);
  font-size: var(--im-font-size-smaller);
}
</style>
