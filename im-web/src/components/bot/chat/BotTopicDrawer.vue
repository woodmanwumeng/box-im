<template>
  <el-drawer
    :model-value="modelValue"
    title="历史话题"
    direction="rtl"
    size="480px"
    @update:model-value="emit('update:modelValue', $event)"
    @open="load">
    <div v-loading="loading" class="topic-list">
      <div v-if="!loading && !topics.length" class="empty">暂无话题</div>
      <div v-for="topic in topics" :key="topic.id" class="topic" :class="{ active: topic.id === activeSessionId }" @click="emit('select', topic.id)">
        <div class="topic-main">
          <div class="topic-title" :title="topic.title || '新话题'">{{ topic.title || '新话题' }}</div>
          <div class="topic-time">{{ formatTime(topic.updated_at) }}</div>
        </div>
        <div class="topic-actions" @click.stop>
          <el-button link size="small" @click="onRename(topic)">改名</el-button>
          <el-button link size="small" type="danger" @click="onDelete(topic)">删除</el-button>
        </div>
      </div>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { deleteTopic, listTopics, renameTopic } from '@/api/bot/chat';
import type { BotTopic } from '@/api/bot/chatTypes';

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  tenantId: { type: Number, required: true },
  activeSessionId: { type: String, default: '' }
});

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void;
  (e: 'select', sessionId: string): void;
  (e: 'deleted', sessionId: string): void;
}>();

const topics = ref<BotTopic[]>([]);
const loading = ref(false);

const load = async () => {
  loading.value = true;
  try {
    topics.value = (await listTopics(props.tenantId)).data || [];
  } catch {
    topics.value = [];
  } finally {
    loading.value = false;
  }
};

const formatTime = (value?: string) => (value ? new Date(value).toLocaleString() : '');

const onRename = async (topic: BotTopic) => {
  try {
    const { value } = await ElMessageBox.prompt('话题名称', '改名', {
      inputValue: topic.title || '',
      confirmButtonText: '保存',
      cancelButtonText: '取消'
    });
    const title = String(value || '').trim();
    if (!title) return;
    await renameTopic(props.tenantId, topic.id, title);
    topic.title = title;
  } catch {
    // 取消或失败（失败时请求层已提示）
  }
};

const onDelete = async (topic: BotTopic) => {
  try {
    await ElMessageBox.confirm(`确认删除话题“${topic.title || '新话题'}”？`, '删除话题', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消'
    });
  } catch {
    return;
  }
  await deleteTopic(props.tenantId, topic.id);
  topics.value = topics.value.filter((t) => t.id !== topic.id);
  ElMessage.success('已删除');
  emit('deleted', topic.id);
};
</script>

<style scoped lang="scss">
.topic-list {
  min-height: 120px;

  .empty {
    padding: 40px 0;
    text-align: center;
    color: var(--im-text-color-light);
  }

  .topic {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 12px;
    border-radius: 6px;
    cursor: pointer;

    &:hover,
    &.active {
      background: var(--im-background-active);
    }

    .topic-main {
      flex: 1;
      min-width: 0;
      text-align: left;
    }

    .topic-title {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 14px;
      line-height: 1.4;
    }

    .topic-time {
      margin-top: 2px;
      color: var(--im-text-color-light);
      font-size: var(--im-font-size-small);
    }

    .topic-actions {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }
  }
}
</style>
