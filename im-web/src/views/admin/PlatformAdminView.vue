<template>
  <div class="platform-admin">
    <section class="section">
      <div class="section-header">
        <h4 class="section-title">{{ '平台管理员' }}</h4>
        <el-button type="primary" @click="openGrantDialog">{{ '添加平台管理员' }}</el-button>
      </div>
      <el-table v-loading="adminLoading" :data="admins" row-key="id">
        <el-table-column :label="'头像'" width="90">
          <template #default="{ row }">
            <HeadImage :id="row.id" :name="row.nickName" :size="36" :url="row.headImage" />
          </template>
        </el-table-column>
        <el-table-column prop="nickName" :label="'昵称'" min-width="160" show-overflow-tooltip />
        <el-table-column prop="userName" :label="'用户名'" min-width="160" show-overflow-tooltip />
        <el-table-column :label="'操作'" width="120">
          <template #default="{ row }">
            <template v-if="row.id !== userStore.userInfo.id">
              <el-tooltip :content="'至少保留 1 名平台管理员'" :disabled="!onlyOneAdmin" placement="top">
                <span>
                  <el-button type="danger" link :disabled="onlyOneAdmin" @click="openRevokeDialog(row)">{{ '撤销' }}</el-button>
                </span>
              </el-tooltip>
            </template>
          </template>
        </el-table-column>
      </el-table>
    </section>

    <section class="section">
      <div class="section-header">
        <h4 class="section-title">{{ '操作记录' }}</h4>
      </div>
      <el-table v-loading="logLoading" :data="logs" row-key="id">
        <el-table-column :label="'时间'" width="180">
          <template #default="{ row }">{{ formatTime(row.createdTime) }}</template>
        </el-table-column>
        <el-table-column prop="operatorName" :label="'操作人'" min-width="120" show-overflow-tooltip />
        <el-table-column prop="targetUserName" :label="'对象'" min-width="120" show-overflow-tooltip />
        <el-table-column :label="'动作'" width="90">
          <template #default="{ row }">
            <el-tag :type="row.action === 'grant_platform_admin' ? 'success' : 'danger'" size="small">
              {{ row.action === 'grant_platform_admin' ? '授予' : '撤销' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="reason" :label="'原因'" min-width="200" show-overflow-tooltip />
      </el-table>
      <el-pagination
        class="pagination"
        layout="prev, next"
        :current-page="logPage"
        :page-size="LOG_PAGE_SIZE"
        :total="logTotal"
        @current-change="onLogPageChange" />
    </section>

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="460px" :close-on-click-modal="false" @closed="resetDialog">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="80px" @submit.prevent>
        <el-form-item v-if="dialogEnabled" :label="'用户'" prop="userId">
          <el-select
            v-model="form.userId"
            filterable
            remote
            reserve-keyword
            :placeholder="'输入昵称或用户名搜索'"
            :remote-method="onSearchUser"
            :loading="searching"
            style="width: 100%">
            <el-option
              v-for="user in candidates"
              :key="user.id"
              :label="`${user.nickName}（${user.userName}）`"
              :value="user.id"
              :disabled="isAdminUser(user)">
              <div class="candidate">
                <HeadImage :id="user.id" :name="user.nickName" :size="24" :url="user.headImageThumb" />
                <span class="candidate-name">{{ user.nickName }}（{{ user.userName }}）</span>
                <span v-if="isAdminUser(user)" class="candidate-tag">{{ '已是平台管理员' }}</span>
              </div>
            </el-option>
          </el-select>
        </el-form-item>
        <el-form-item v-else :label="'用户'">
          <span>{{ revokeTarget?.nickName }}（{{ revokeTarget?.userName }}）</span>
        </el-form-item>
        <el-form-item :label="'原因'" prop="reason">
          <el-input v-model="form.reason" type="textarea" :rows="3" maxlength="200" show-word-limit :placeholder="'请填写操作原因'" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">{{ '取消' }}</el-button>
        <el-button type="primary" :loading="submitting" @click="onSubmit">{{ '确认' }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import HeadImage from '@/components/common/HeadImage.vue';
import { listAdminOpLogs, listPlatformAdmins, setPlatformAdmin } from '@/api/admin';
import type { AdminOpLogVO, PlatformAdminVO } from '@/api/admin/types';
import { searchUser } from '@/api/user';
import type { UserVO } from '@/api/user/types';
import { useUserStore } from '@/stores/user';

const LOG_PAGE_SIZE = 20;
const PLATFORM_ADMIN_USER_TYPE = 3;

const userStore = useUserStore();
const admins = ref<PlatformAdminVO[]>([]);
const adminLoading = ref(false);
const logs = ref<AdminOpLogVO[]>([]);
const logLoading = ref(false);
const logPage = ref(1);
const logTotal = ref(0);
const dialogVisible = ref(false);
const dialogEnabled = ref(true);
const revokeTarget = ref<PlatformAdminVO>();
const candidates = ref<UserVO[]>([]);
const searching = ref(false);
const submitting = ref(false);
const formRef = ref<FormInstance>();
const form = reactive({ userId: undefined as number | undefined, reason: '' });
let searchSeq = 0;

const onlyOneAdmin = computed(() => admins.value.length <= 1);
const dialogTitle = computed(() => (dialogEnabled.value ? '添加平台管理员' : '撤销平台管理员'));

const rules = computed<FormRules>(() => ({
  userId: [{ required: dialogEnabled.value, message: '请选择用户', trigger: 'change' }],
  reason: [
    { required: true, whitespace: true, message: '请填写操作原因', trigger: 'blur' },
    { max: 200, message: '原因最多 200 字', trigger: 'blur' }
  ]
}));

const isAdminUser = (user: UserVO) => {
  return user.type === PLATFORM_ADMIN_USER_TYPE || admins.value.some((admin) => admin.id === user.id);
};

const formatTime = (value: string | number) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString('zh-CN', { hour12: false });
};

const loadAdmins = async () => {
  adminLoading.value = true;
  try {
    admins.value = await listPlatformAdmins();
  } finally {
    adminLoading.value = false;
  }
};

const loadLogs = async (page: number) => {
  logLoading.value = true;
  try {
    const data = await listAdminOpLogs(page, LOG_PAGE_SIZE);
    logs.value = data;
    logPage.value = page;
    logTotal.value = (page - 1) * LOG_PAGE_SIZE + data.length + (data.length === LOG_PAGE_SIZE ? 1 : 0);
  } finally {
    logLoading.value = false;
  }
};

const onLogPageChange = (page: number) => {
  void loadLogs(page);
};

const resetDialog = () => {
  form.userId = undefined;
  form.reason = '';
  candidates.value = [];
  revokeTarget.value = undefined;
  formRef.value?.clearValidate();
};

const openGrantDialog = () => {
  dialogEnabled.value = true;
  dialogVisible.value = true;
};

const openRevokeDialog = (admin: PlatformAdminVO) => {
  dialogEnabled.value = false;
  revokeTarget.value = admin;
  dialogVisible.value = true;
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

const onSubmit = async () => {
  const valid = await formRef.value?.validate().catch(() => false);
  if (!valid) {
    return;
  }
  const userId = dialogEnabled.value ? form.userId : revokeTarget.value?.id;
  if (userId === undefined) {
    return;
  }
  submitting.value = true;
  const enabled = dialogEnabled.value;
  await setPlatformAdmin(userId, enabled, form.reason.trim())
    .then(async () => {
      ElMessage.success(enabled ? '已添加平台管理员' : '已撤销平台管理员');
      dialogVisible.value = false;
      await Promise.all([loadAdmins(), loadLogs(1)]);
    })
    .catch(() => undefined)
    .finally(() => {
      submitting.value = false;
    });
};

onMounted(() => {
  void loadAdmins();
  void loadLogs(1);
});
</script>

<style lang="scss" scoped>
.platform-admin {
  padding: 20px;

  .section {
    margin-bottom: 24px;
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

  .pagination {
    justify-content: flex-end;
    margin-top: 12px;
  }

  .candidate {
    display: flex;
    align-items: center;
    gap: 8px;

    .candidate-name {
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .candidate-tag {
      color: #999;
      font-size: var(--im-font-size-smaller);
    }
  }
}
</style>
