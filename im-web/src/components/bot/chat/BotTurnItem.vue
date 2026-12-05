<template>
  <div class="bot-turn" :class="turn.role">
    <template v-if="turn.role === 'user'">
      <div class="bubble user-bubble">{{ turn.content }}</div>
      <HeadImage :id="mine.id" :size="36" :name="mine.nickName" :url="mine.headImageThumb" />
    </template>
    <template v-else>
      <HeadImage :id="bot.tenantId" :size="36" :name="bot.displayName" :url="bot.avatar || undefined" />
      <div class="assistant-body">
        <div class="assistant-name">{{ bot.displayName }}</div>
        <div class="bubble assistant-bubble">
          <details v-if="turn.thinking" class="thinking">
            <summary>思考过程</summary>
            <div class="thinking-text">{{ turn.thinking }}</div>
          </details>
          <details v-if="toolSteps.length" class="steps">
            <summary>执行步骤（{{ toolSteps.length }}）</summary>
            <div v-for="step in toolSteps" :key="step.id" class="step">
              <div class="step-name">
                <el-icon v-if="step.pending" class="is-loading"><Loading /></el-icon>
                <el-icon v-else-if="step.success === false" class="failed"><CircleClose /></el-icon>
                <el-icon v-else class="ok"><CircleCheck /></el-icon>
                <span>调用工具：{{ step.name }}</span>
              </div>
              <div v-if="step.args" class="step-text">{{ step.args }}</div>
              <div v-if="step.result" class="step-text result">{{ step.result }}</div>
            </div>
          </details>
          <BotSubtaskPanel v-if="hasSubtasks" :turn="turn" />
          <BotPromptCard
            v-for="prompt in turn.prompts"
            :key="prompt.pendingId"
            :prompt="prompt"
            :source="promptSource(prompt)"
            :submitting="submittingPrompt === prompt.pendingId"
            @resolve="(p, response) => emit('resolve', turn, p, response)" />
          <div v-if="answer" class="answer markdown-body" v-html="answerHtml" />
          <div v-else-if="turn.status === 'streaming'" class="answer waiting">
            <el-icon class="is-loading"><Loading /></el-icon>
            <span>{{ hasSubtasks ? '专业智能体处理中…' : '思考中…' }}</span>
          </div>
          <div v-if="references.length" class="references">
            <div class="references-title">引用来源</div>
            <div v-for="ref in references" :key="ref.key" class="reference" :title="ref.content">{{ ref.title }}</div>
          </div>
          <div v-if="turn.status === 'awaiting'" class="turn-status warning">等待你的确认后继续</div>
          <div v-else-if="turn.status === 'stopped'" class="turn-status">已停止生成</div>
          <div v-else-if="turn.status === 'error'" class="turn-status error">
            <span>{{ turn.error || '回答出错' }}</span>
            <el-button v-if="retryable" link type="primary" size="small" @click="emit('retry', turn)">重试</el-button>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, type PropType } from 'vue';
import { CircleCheck, CircleClose, Loading } from '@element-plus/icons-vue';
import HeadImage from '@/components/common/HeadImage.vue';
import BotPromptCard from '@/components/bot/chat/BotPromptCard.vue';
import BotSubtaskPanel from '@/components/bot/chat/BotSubtaskPanel.vue';
import type { BotVO } from '@/api/bot/types';
import type { UserVO } from '@/api/user/types';
import { answerText, taskForPrompt, type BotPrompt, type BotTurn } from '@/utils/botTurn';
import { renderAnswerMarkdown } from '@/utils/markdown';

const props = defineProps({
  turn: { type: Object as PropType<BotTurn>, required: true },
  bot: { type: Object as PropType<BotVO>, required: true },
  mine: { type: Object as PropType<UserVO>, required: true },
  retryable: { type: Boolean, default: false },
  submittingPrompt: { type: String, default: '' }
});

const emit = defineEmits<{
  (e: 'resolve', turn: BotTurn, prompt: BotPrompt, response: Record<string, unknown>): void;
  (e: 'retry', turn: BotTurn): void;
}>();

const answer = computed(() => answerText(props.turn));
const answerHtml = computed(() => renderAnswerMarkdown(answer.value, props.turn.status === 'streaming' ? ' ▍' : ''));
const toolSteps = computed(() => props.turn.steps.filter((s) => !s.delegate));
const hasSubtasks = computed(() => props.turn.tasks.length > 0 || props.turn.steps.some((s) => s.delegate));

const references = computed(() => {
  const seen = new Set<string>();
  const list: { key: string; title: string; content?: string }[] = [];
  props.turn.references.forEach((ref, index) => {
    const key = ref.knowledge_id || ref.id || String(index);
    if (seen.has(key)) return;
    seen.add(key);
    list.push({ key, title: ref.knowledge_title || '知识片段', content: ref.content });
  });
  return list;
});

const promptSource = (prompt: BotPrompt) => {
  const task = taskForPrompt(props.turn, prompt);
  return task?.display_name || task?.name || prompt.delegatedTask || '';
};
</script>

<style scoped lang="scss">
.bot-turn {
  display: flex;
  gap: 10px;
  padding: 10px 16px;
  text-align: left;

  &.user {
    justify-content: flex-end;
  }

  .bubble {
    max-width: 720px;
    padding: 8px 12px;
    border-radius: 8px;
    word-break: break-word;
  }

  .user-bubble {
    white-space: pre-wrap;
    color: #fff;
    background: var(--im-color-primary);
  }

  .assistant-body {
    flex: 1;
    min-width: 0;

    .assistant-name {
      margin-bottom: 4px;
      color: var(--im-text-color-light);
      font-size: var(--im-font-size-small);
    }
  }

  .assistant-bubble {
    display: inline-block;
    min-width: 120px;
    background: #fff;
    box-shadow: var(--im-box-shadow-lighter);
  }

  details {
    margin-bottom: 6px;
    color: var(--im-text-color-light);
    font-size: var(--im-font-size-small);

    summary {
      cursor: pointer;
    }
  }

  .thinking-text,
  .step-text {
    margin: 4px 0 4px 14px;
    white-space: pre-wrap;
    word-break: break-word;
  }

  .step-text.result {
    color: var(--im-text-color-lighter);
  }

  .step-name {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-top: 4px;

    .ok {
      color: var(--im-color-success);
    }

    .failed {
      color: var(--im-color-danger);
    }
  }

  .answer.waiting {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--im-text-color-light);
  }

  .references {
    margin-top: 8px;
    padding-top: 6px;
    border-top: 1px dashed rgba(0, 0, 0, 0.08);
    font-size: var(--im-font-size-small);

    .references-title {
      color: var(--im-text-color-light);
    }

    .reference {
      color: var(--im-color-primary);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  .turn-status {
    margin-top: 6px;
    color: var(--im-text-color-light);
    font-size: var(--im-font-size-small);

    &.warning {
      color: var(--im-color-warning);
    }

    &.error {
      color: var(--im-color-danger);
    }
  }
}

.markdown-body {
  line-height: 1.6;

  :deep(p) {
    margin: 0 0 6px;
  }

  :deep(pre.hljs) {
    padding: 8px 10px;
    overflow: auto;
    border-radius: 4px;
    background: #f6f8fa;
    font-size: 12px;
  }

  :deep(code) {
    font-family: Menlo, Consolas, monospace;
  }

  :deep(table) {
    border-collapse: collapse;

    td,
    th {
      padding: 4px 8px;
      border: 1px solid rgba(0, 0, 0, 0.1);
    }
  }

  :deep(ul),
  :deep(ol) {
    padding-left: 20px;
  }

  :deep(.citation) {
    display: inline-block;
    max-width: 180px;
    margin: 0 2px;
    padding: 0 6px;
    overflow: hidden;
    border-radius: 4px;
    background: var(--im-color-primary-light-9);
    color: var(--im-color-primary);
    font-size: 12px;
    line-height: 18px;
    white-space: nowrap;
    text-overflow: ellipsis;
    vertical-align: 1px;
    text-decoration: none;
    cursor: default;
  }

  :deep(.citation-kb)::before {
    content: '📄 ';
  }

  :deep(a.citation-web) {
    cursor: pointer;

    &::before {
      content: '🔗 ';
    }

    &:hover {
      background: var(--im-color-primary-light-8);
    }
  }
}
</style>
