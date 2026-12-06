<template>
  <div class="space-admin">
    <section class="section">
      <div class="section-header">
        <h4 class="section-title">{{ '机器人(Bot)' }}</h4>
        <el-button type="primary" @click="openCreateDialog">{{ '创建机器人(Bot)' }}</el-button>
      </div>
      <el-table v-loading="loading" :data="spaces" row-key="tenantId">
        <el-table-column :label="'头像'" width="80">
          <template #default="{ row }">
            <HeadImage :id="row.tenantId" :name="row.displayName" :size="36" :url="row.avatar || undefined" />
          </template>
        </el-table-column>
        <el-table-column prop="displayName" :label="'Bot 昵称'" min-width="140" show-overflow-tooltip />
        <el-table-column prop="handle" :label="'用户名(ID)'" min-width="160" show-overflow-tooltip />
        <el-table-column prop="roleName" :label="'角色'" min-width="120" show-overflow-tooltip />
        <el-table-column prop="memberCount" :label="'成员数'" width="90" />
        <el-table-column :label="'状态'" width="90">
          <template #default="{ row }">
            <el-tag :type="row.enabled ? 'success' : 'info'" size="small">{{ row.enabled ? '启用' : '停用' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column :label="'操作'" width="340">
          <template #default="{ row }">
            <el-button type="primary" link @click="openManage(row)">{{ '管理机器人(Bot)' }}</el-button>
            <el-button type="primary" link @click="openDrawer(row, 'profile')">{{ '资料' }}</el-button>
            <el-button type="primary" link @click="openDrawer(row, 'coordinator')">{{ '委派' }}</el-button>
            <el-button type="primary" link @click="openMembers(row)">{{ '成员' }}</el-button>
            <el-button type="danger" link @click="onDelete(row)">{{ '删除' }}</el-button>
          </template>
        </el-table-column>
      </el-table>
    </section>

    <el-dialog v-model="dialogVisible" :title="'创建机器人(Bot)'" width="520px" :close-on-click-modal="false" @closed="resetForm">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px" @submit.prevent>
        <el-form-item :label="'Bot 昵称'" prop="displayName">
          <el-input v-model="form.displayName" maxlength="64" :placeholder="'如：天气助手'" />
        </el-form-item>
        <el-form-item :label="'用户名(ID)'" prop="handle" :error="handleError">
          <el-input v-model="form.handle" maxlength="64" :placeholder="'如：bot.common.weather'" @blur="onCheckHandle" />
        </el-form-item>
        <el-form-item :label="'角色'" prop="roleName">
          <el-input v-model="form.roleName" maxlength="64" :placeholder="'如：天气助手'" />
        </el-form-item>
        <el-form-item :label="'设定'" prop="description">
          <el-input
            v-model="form.description"
            type="textarea"
            :rows="4"
            maxlength="2000"
            show-word-limit
            :placeholder="'向成员介绍这个 Bot 能做什么'" />
        </el-form-item>
        <el-form-item :label="'头像地址'" prop="avatar">
          <el-input v-model="form.avatar" maxlength="500" :placeholder="'可选，留空时按昵称首字生成'" />
        </el-form-item>
        <el-form-item :label="'排序'" prop="sort">
          <el-input-number v-model="form.sort" :min="0" :max="9999" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">{{ '取消' }}</el-button>
        <el-button type="primary" :loading="submitting" @click="onCreate">{{ '创建' }}</el-button>
      </template>
    </el-dialog>

    <SpaceMembersDrawer v-model="membersVisible" :space="membersSpace" @changed="loadSpaces" />
    <BotProfileDrawer v-model="profileVisible" :tenant-id="membersSpace?.tenantId" :name="membersSpace?.displayName" @changed="loadSpaces" />
    <CoordinatorDrawer v-model="coordinatorVisible" :tenant-id="membersSpace?.tenantId" :name="membersSpace?.displayName" />
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus';
import HeadImage from '@/components/common/HeadImage.vue';
import SpaceMembersDrawer from '@/components/bot/SpaceMembersDrawer.vue';
import BotProfileDrawer from '@/components/bot/BotProfileDrawer.vue';
import CoordinatorDrawer from '@/components/bot/CoordinatorDrawer.vue';
import { checkHandle, createSpace, deleteSpace, listSpaces } from '@/api/bot';
import type { SpaceVO } from '@/api/bot/types';

const HANDLE_PATTERN = /^bot(\.[a-z0-9-]+)+$/;

const spaces = ref<SpaceVO[]>([]);
const loading = ref(false);
const dialogVisible = ref(false);
const submitting = ref(false);
const handleError = ref('');
const formRef = ref<FormInstance>();
const membersVisible = ref(false);
const membersSpace = ref<SpaceVO>();
const profileVisible = ref(false);
const coordinatorVisible = ref(false);
const router = useRouter();
const form = reactive({ displayName: '', handle: '', roleName: '', description: '', avatar: '', sort: 0 });

const rules: FormRules = {
  displayName: [{ required: true, whitespace: true, message: '请填写 Bot 昵称', trigger: 'blur' }],
  handle: [
    { required: true, message: '请填写用户名', trigger: 'blur' },
    { pattern: HANDLE_PATTERN, message: '格式为 bot.xxx，只能包含小写字母、数字和中划线', trigger: 'blur' }
  ],
  roleName: [{ required: true, whitespace: true, message: '请填写角色', trigger: 'blur' }]
};

const loadSpaces = async () => {
  loading.value = true;
  try {
    spaces.value = await listSpaces();
  } finally {
    loading.value = false;
  }
};

const resetForm = () => {
  Object.assign(form, { displayName: '', handle: '', roleName: '', description: '', avatar: '', sort: 0 });
  handleError.value = '';
  formRef.value?.clearValidate();
};

const openCreateDialog = () => {
  dialogVisible.value = true;
};

const onCheckHandle = async () => {
  handleError.value = '';
  const handle = form.handle.trim();
  if (!HANDLE_PATTERN.test(handle)) {
    return;
  }
  const { available } = await checkHandle(handle);
  if (handle === form.handle.trim() && !available) {
    handleError.value = '该用户名已被占用';
  }
};

const onCreate = async () => {
  const valid = await formRef.value?.validate().catch(() => false);
  if (!valid || handleError.value) {
    return;
  }
  submitting.value = true;
  try {
    await createSpace({
      displayName: form.displayName.trim(),
      handle: form.handle.trim(),
      roleName: form.roleName.trim(),
      description: form.description.trim(),
      avatar: form.avatar.trim(),
      sort: form.sort
    });
    ElMessage.success('机器人(Bot)已创建');
    dialogVisible.value = false;
    await loadSpaces();
  } catch {
    // 错误提示由请求拦截器显示
  } finally {
    submitting.value = false;
  }
};

const onDelete = async (space: SpaceVO) => {
  try {
    await ElMessageBox.confirm(
      `删除后该机器人(Bot)的知识库、智能体和对话都将不可用，成员的通讯录中不再显示 “${space.displayName}”。确定删除吗？`,
      '删除机器人(Bot)',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
    );
  } catch {
    return;
  }
  await deleteSpace(space.tenantId);
  ElMessage.success('机器人(Bot)已删除');
  await loadSpaces();
};

const openMembers = (space: SpaceVO) => {
  membersSpace.value = space;
  membersVisible.value = true;
};

const openDrawer = (space: SpaceVO, drawer: 'profile' | 'coordinator') => {
  membersSpace.value = space;
  if (drawer === 'profile') {
    profileVisible.value = true;
  } else {
    coordinatorVisible.value = true;
  }
};

const openManage = (space: SpaceVO) => {
  void router.push({ name: 'SpaceManage', params: { tenantId: space.tenantId }, query: { name: space.displayName } });
};

onMounted(() => {
  void loadSpaces();
});
</script>

<style lang="scss" scoped>
.space-admin {
  padding: 20px;

  .section {
    padding: 16px 20px;
    border-radius: 10px;
    background: white;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
  }

  .section-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12px;

    .section-title {
      margin: 0;
      font-size: var(--im-font-size-large);
      font-weight: 600;
      color: #333;
    }
  }
}
</style>
