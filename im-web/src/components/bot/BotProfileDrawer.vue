<template>
  <el-drawer
    :model-value="modelValue"
    :title="`Bot 资料 - ${name}`"
    size="520px"
    @update:model-value="emit('update:modelValue', $event)"
    @open="onOpen">
    <el-form ref="formRef" v-loading="loading" :model="form" :rules="rules" label-width="100px" @submit.prevent>
      <el-form-item :label="'Bot 昵称'" prop="displayName">
        <el-input v-model="form.displayName" maxlength="64" />
      </el-form-item>
      <el-form-item :label="'用户名(ID)'" prop="handle" :error="handleError">
        <el-input v-model="form.handle" maxlength="64" :disabled="!userStore.isPlatformAdmin" @blur="onCheckHandle" />
      </el-form-item>
      <el-form-item :label="'角色'" prop="roleName">
        <el-input v-model="form.roleName" maxlength="64" />
      </el-form-item>
      <el-form-item :label="'头像地址'" prop="avatar">
        <el-input v-model="form.avatar" maxlength="500" :placeholder="'留空时按昵称首字生成'" />
      </el-form-item>
      <el-form-item :label="'排序'" prop="sort">
        <el-input-number v-model="form.sort" :min="0" :max="9999" :disabled="!userStore.isPlatformAdmin" />
      </el-form-item>
      <el-form-item :label="'启用'" prop="enabled">
        <el-switch v-model="form.enabled" :disabled="!userStore.isPlatformAdmin" />
        <span class="hint">{{ '停用后成员的通讯录中不再显示该 Bot' }}</span>
      </el-form-item>
      <el-form-item v-if="!userStore.isPlatformAdmin">
        <span class="hint">{{ '用户名、排序和启用状态只有平台管理员可以修改' }}</span>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="emit('update:modelValue', false)">{{ '取消' }}</el-button>
      <el-button type="primary" :loading="saving" :disabled="loading" @click="onSave">{{ '保存' }}</el-button>
    </template>
  </el-drawer>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import { checkHandle, getBotProfile, updateBotProfile } from '@/api/bot';
import { useUserStore } from '@/stores/user';

const HANDLE_PATTERN = /^bot(\.[a-z0-9-]+)+$/;

const props = defineProps<{ modelValue: boolean; tenantId?: number; name?: string }>();
const userStore = useUserStore();

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void;
  (e: 'changed'): void;
}>();

const formRef = ref<FormInstance>();
const loading = ref(false);
const saving = ref(false);
const handleError = ref('');
const originalHandle = ref('');
const form = reactive({ displayName: '', handle: '', roleName: '', avatar: '', sort: 0, enabled: true });

const rules: FormRules = {
  displayName: [{ required: true, whitespace: true, message: '请填写 Bot 昵称', trigger: 'blur' }],
  handle: [
    { required: true, message: '请填写用户名', trigger: 'blur' },
    { pattern: HANDLE_PATTERN, message: '格式为 bot.xxx，只能包含小写字母、数字和中划线', trigger: 'blur' }
  ],
  roleName: [{ required: true, whitespace: true, message: '请填写角色', trigger: 'blur' }]
};

const onOpen = async () => {
  if (!props.tenantId) {
    return;
  }
  handleError.value = '';
  formRef.value?.clearValidate();
  loading.value = true;
  try {
    const profile = await getBotProfile(props.tenantId);
    Object.assign(form, {
      displayName: profile.displayName,
      handle: profile.handle,
      roleName: profile.roleName,
      avatar: profile.avatar || '',
      sort: profile.sort,
      enabled: profile.enabled
    });
    originalHandle.value = profile.handle;
  } catch {
    emit('update:modelValue', false);
  } finally {
    loading.value = false;
  }
};

const onCheckHandle = async () => {
  handleError.value = '';
  const handle = form.handle.trim();
  if (handle === originalHandle.value || !HANDLE_PATTERN.test(handle)) {
    return;
  }
  const { available } = await checkHandle(handle);
  if (handle === form.handle.trim() && !available) {
    handleError.value = '该用户名已被占用';
  }
};

const onSave = async () => {
  const valid = await formRef.value?.validate().catch(() => false);
  if (!valid || handleError.value || !props.tenantId) {
    return;
  }
  saving.value = true;
  try {
    await updateBotProfile(props.tenantId, {
      displayName: form.displayName.trim(),
      handle: form.handle.trim(),
      roleName: form.roleName.trim(),
      avatar: form.avatar.trim(),
      sort: form.sort,
      enabled: form.enabled
    });
    ElMessage.success('Bot 资料已保存');
    emit('update:modelValue', false);
    emit('changed');
  } catch {
    // 错误提示由请求拦截器显示
  } finally {
    saving.value = false;
  }
};
</script>

<style lang="scss" scoped>
.hint {
  margin-left: 12px;
  color: var(--im-text-color-light);
  font-size: var(--im-font-size-small);
}
</style>
