<template>
  <div class="bot-subtask-panel">
    <div class="panel-title">子任务（{{ items.length }}）</div>
    <div v-for="item in items" :key="item.key" class="subtask">
      <div class="subtask-head" @click="toggle(item.key)">
        <el-icon class="arrow" :class="{ open: opened.has(item.key) }"><ArrowRight /></el-icon>
        <span class="subtask-name">交给 {{ item.agentName }} 处理：{{ item.taskName }}</span>
        <el-tag size="small" :type="tagType(item.status)" effect="plain">{{ statusLabel(item.status) }}</el-tag>
      </div>
      <div v-if="item.progress" class="subtask-progress">{{ item.progress }}</div>
      <div v-if="opened.has(item.key)" class="subtask-detail">
        <div v-if="item.task" class="detail-block">
          <div class="detail-label">任务</div>
          <div class="detail-text">{{ item.task }}</div>
        </div>
        <div v-if="item.latest" class="detail-block">
          <div class="detail-label">最新进展</div>
          <div class="detail-text">{{ item.latest }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, type PropType } from 'vue';
import { ArrowRight } from '@element-plus/icons-vue';
import type { BotTurn } from '@/utils/botTurn';
import { TASK_STATUS_LABELS } from '@/utils/botTurn';

const props = defineProps({
  turn: { type: Object as PropType<BotTurn>, required: true }
});

interface SubtaskItem {
  key: string;
  agentName: string;
  taskName: string;
  status: string;
  task?: string;
  latest?: string;
  progress?: string;
}

const opened = ref(new Set<string>());

const items = computed<SubtaskItem[]>(() => {
  const delegateSteps = props.turn.steps.filter((s) => s.delegate);
  const list: SubtaskItem[] = props.turn.tasks.map((task) => {
    const step = delegateSteps.find((s) => s.taskName === task.name);
    const progress = task.progress?.tool_name ? `正在调用 ${task.progress.tool_name}` : task.progress?.phase || '';
    return {
      key: task.id,
      agentName: task.display_name || task.name,
      taskName: task.name,
      status: task.status,
      task: step?.args,
      latest: task.latest_message,
      progress: ['running', 'queued'].includes(task.status) ? progress : ''
    };
  });
  for (const step of delegateSteps) {
    if (step.name !== 'spawn_agent' || list.some((item) => item.taskName === step.taskName)) continue;
    list.push({
      key: step.id,
      agentName: step.agentId || '专业智能体',
      taskName: step.taskName || '',
      status: step.pending ? 'queued' : step.success === false ? 'failed' : 'running',
      task: step.args,
      latest: step.result
    });
  }
  return list;
});

const statusLabel = (status: string) => TASK_STATUS_LABELS[status] || status;

const tagType = (status: string) => {
  if (status === 'succeeded') return 'success';
  if (['failed', 'needs_attention'].includes(status)) return 'danger';
  if (status === 'waiting') return 'warning';
  if (['interrupted', 'cancelled', 'cancelling'].includes(status)) return 'info';
  return 'primary';
};

const toggle = (key: string) => {
  const next = new Set(opened.value);
  if (next.has(key)) {
    next.delete(key);
  } else {
    next.add(key);
  }
  opened.value = next;
};
</script>

<style scoped lang="scss">
.bot-subtask-panel {
  margin: 8px 0;
  padding: 8px 10px;
  border-radius: 6px;
  background: var(--im-background-active);

  .panel-title {
    margin-bottom: 4px;
    color: var(--im-text-color-light);
    font-size: var(--im-font-size-small);
  }

  .subtask {
    padding: 4px 0;

    .subtask-head {
      display: flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;

      .arrow {
        transition: transform 0.2s;

        &.open {
          transform: rotate(90deg);
        }
      }

      .subtask-name {
        flex: 1;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }

    .subtask-progress {
      margin-left: 20px;
      color: var(--im-text-color-light);
      font-size: var(--im-font-size-small);
    }

    .subtask-detail {
      margin: 4px 0 0 20px;

      .detail-block + .detail-block {
        margin-top: 4px;
      }

      .detail-label {
        color: var(--im-text-color-light);
        font-size: var(--im-font-size-small);
      }

      .detail-text {
        white-space: pre-wrap;
        word-break: break-word;
      }
    }
  }
}
</style>
