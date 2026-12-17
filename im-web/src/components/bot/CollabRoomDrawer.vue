<template>
  <el-drawer
    v-model="visible"
    :title="isEdit ? '管理多 Bot 协同室' : '新建多 Bot 协同室'"
    size="640px"
    destroy-on-close
    append-to-body>
    <el-alert
      type="info"
      :closable="false"
      show-icon
      class="info-alert"
      title="多 Bot 协同说明"
      description="支持两种协同方式：① 不 @ 任何 Bot 时，由企业内网总控自动调度所选企业空间 Bot 并行分析并综合汇总；② 使用 @ 指定单个或多个 Bot 进行接力或并行对比。企业空间数据不会自动发往私有外网 Bot。" />

    <el-form ref="formRef" :model="form" :rules="rules" label-position="top">
      <el-form-item label="协同室名称" prop="title">
        <el-input v-model="form.title" maxlength="64" placeholder="例如：跨部门项目评审室 / 研发与法务协同" />
      </el-form-item>

      <el-form-item label="默认协同模式">
        <el-radio-group v-model="form.defaultMode">
          <el-radio-button value="auto">自动总控编排（不 @ 时自动调度）</el-radio-button>
          <el-radio-button value="mention">手动 @Bot（接力 / 并行对比）</el-radio-button>
        </el-radio-group>
      </el-form-item>

      <el-form-item label="选择企业空间 Bot（内网可信，支持自动编排与 @ 调用）">
        <div v-if="!enterpriseBots.length" class="empty-hint">暂无可用的企业空间 Bot</div>
        <el-checkbox-group v-else v-model="selectedEnterpriseIds" class="bot-checkbox-grid">
          <el-checkbox v-for="bot in enterpriseBots" :key="bot.tenantId" :value="bot.tenantId" border>
            <span class="chk-name">{{ bot.displayName }}</span>
            <span class="chk-role">{{ bot.roleName }}</span>
          </el-checkbox>
        </el-checkbox-group>
      </el-form-item>

      <el-form-item label="是否允许挂载私有外网 Bot">
        <el-switch v-model="form.allowPrivateBot" />
        <span class="switch-tip">开启后仅允许手动 `@私有Bot` 调用；引用企业空间回答外发时将强制触发安全风控确认</span>
      </el-form-item>

      <el-form-item v-if="form.allowPrivateBot" label="选择私有 Bot（外网通用模型）">
        <div v-if="!privateBots.length" class="empty-hint">您尚未配置私有 Bot，可在「联系人 → 私有Bot」中添加</div>
        <el-checkbox-group v-else v-model="selectedPrivateIds" class="bot-checkbox-grid">
          <el-checkbox v-for="p in privateBots" :key="p.id" :value="p.id" border>
            <span class="chk-name">{{ p.name }}</span>
            <span class="chk-role private">{{ p.modelName }}</span>
          </el-checkbox>
        </el-checkbox-group>
      </el-form-item>
    </el-form>

    <template #footer>
      <div class="drawer-footer">
        <el-button v-if="isEdit && room" type="danger" plain @click="onDelete">删除协同室</el-button>
        <div class="spacer" />
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="onSubmit">
          {{ isEdit ? '保存配置' : '创建并进入' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus';
import {
  createCollabRoom,
  deleteCollabRoom,
  updateCollabRoom,
  updateCollabRoomBots,
  type CollabBotRef,
  type CollabRoomVO
} from '@/api/bot/collab';
import { useBotStore } from '@/stores/bot';
import { useCollabStore } from '@/stores/collab';
import { usePrivateBotStore } from '@/stores/privateBot';

const props = defineProps<{
  modelValue: boolean;
  room?: CollabRoomVO;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', v: boolean): void;
  (e: 'saved', room: CollabRoomVO): void;
  (e: 'deleted', roomId: string): void;
}>();

const botStore = useBotStore();
const privateBotStore = usePrivateBotStore();
const collabStore = useCollabStore();

const formRef = ref<FormInstance>();
const saving = ref(false);
const selectedEnterpriseIds = ref<number[]>([]);
const selectedPrivateIds = ref<number[]>([]);

const visible = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v)
});

const isEdit = computed(() => !!props.room);
const enterpriseBots = computed(() => botStore.bots);
const privateBots = computed(() => privateBotStore.bots);

const form = reactive<{
  title: string;
  defaultMode: 'auto' | 'mention';
  allowPrivateBot: boolean;
}>({
  title: '',
  defaultMode: 'auto',
  allowPrivateBot: false
});

const rules: FormRules = {
  title: [{ required: true, message: '请输入协同室名称', trigger: 'blur' }]
};

watch(
  () => [props.modelValue, props.room] as const,
  ([open, r]) => {
    if (!open) return;
    void botStore.loadBots().catch(() => undefined);
    void privateBotStore.refreshBots();
    if (r) {
      form.title = r.title;
      form.defaultMode = r.defaultMode || 'auto';
      form.allowPrivateBot = !!r.allowPrivateBot;
      selectedEnterpriseIds.value = r.bots.filter((b) => b.botType === 1 && b.available).map((b) => b.targetId);
      selectedPrivateIds.value = r.bots.filter((b) => b.botType === 2 && b.available).map((b) => b.targetId);
    } else {
      form.title = '';
      form.defaultMode = 'auto';
      form.allowPrivateBot = false;
      selectedEnterpriseIds.value = enterpriseBots.value.map((b) => b.tenantId);
      selectedPrivateIds.value = [];
    }
  },
  { immediate: true }
);

const buildBotRefs = (): CollabBotRef[] => {
  const list: CollabBotRef[] = [];
  for (const tid of selectedEnterpriseIds.value) {
    list.push({ botType: 1, targetId: tid });
  }
  if (form.allowPrivateBot) {
    for (const pid of selectedPrivateIds.value) {
      list.push({ botType: 2, targetId: pid });
    }
  }
  return list;
};

const onSubmit = async () => {
  const valid = await formRef.value?.validate().catch(() => false);
  if (!valid) return;
  const bots = buildBotRefs();
  if (!bots.length) {
    ElMessage.warning('请至少选择一个 Bot 加入协同室');
    return;
  }
  saving.value = true;
  try {
    let saved: CollabRoomVO;
    if (isEdit.value && props.room) {
      await updateCollabRoom(props.room.id, {
        title: form.title.trim(),
        defaultMode: form.defaultMode,
        allowPrivateBot: form.allowPrivateBot
      });
      saved = await updateCollabRoomBots(props.room.id, bots);
      ElMessage.success('协同室配置已更新');
    } else {
      saved = await createCollabRoom({
        title: form.title.trim(),
        defaultMode: form.defaultMode,
        allowPrivateBot: form.allowPrivateBot,
        bots
      });
      ElMessage.success('多 Bot 协同室已创建');
    }
    collabStore.upsertRoom(saved);
    emit('saved', saved);
    visible.value = false;
  } catch {
    // 拦截器提示
  } finally {
    saving.value = false;
  }
};

const onDelete = async () => {
  if (!props.room) return;
  try {
    await ElMessageBox.confirm(`确认删除协同室「${props.room.title}」及其所有协同记录？`, '删除协同室', {
      confirmButtonText: '确认删除',
      cancelButtonText: '取消',
      type: 'warning'
    });
    await deleteCollabRoom(props.room.id);
    collabStore.removeRoomLocal(props.room.id);
    emit('deleted', props.room.id);
    visible.value = false;
    ElMessage.success('协同室已删除');
  } catch {
    // 取消
  }
};
</script>

<style scoped lang="scss">
.info-alert {
  margin-bottom: 16px;
}

.bot-checkbox-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;

  :deep(.el-checkbox) {
    margin-right: 0;
  }

  .chk-name {
    font-weight: 500;
  }

  .chk-role {
    margin-left: 6px;
    font-size: 11px;
    color: var(--im-text-color-light);

    &.private {
      color: #b45309;
    }
  }
}

.empty-hint {
  font-size: 13px;
  color: var(--im-text-color-light);
}

.switch-tip {
  margin-left: 10px;
  font-size: 12px;
  color: var(--im-text-color-light);
}

.drawer-footer {
  display: flex;
  align-items: center;
  gap: 8px;

  .spacer {
    flex: 1;
  }
}
</style>
