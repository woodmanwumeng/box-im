<template>
  <div class="bot-prompt-card" :class="{ resolved: prompt.resolved }">
    <div class="prompt-head">
      <el-icon><WarningFilled /></el-icon>
      <span class="prompt-title">{{ isApproval ? '需要你的批准' : '智能体在向你提问' }}</span>
      <span v-if="source" class="prompt-source">来自 {{ source }}</span>
    </div>
    <template v-if="isApproval">
      <div v-if="prompt.toolName" class="prompt-line">工具：{{ prompt.toolName }}</div>
      <div v-if="prompt.description" class="prompt-line">{{ prompt.description }}</div>
      <pre v-if="prompt.args" class="prompt-args">{{ prompt.args }}</pre>
      <div v-if="!prompt.resolved" class="prompt-actions">
        <el-button size="small" :loading="submitting" @click="submit({ approved: false })">拒绝</el-button>
        <el-button size="small" type="primary" :loading="submitting" @click="submit({ approved: true })">批准</el-button>
      </div>
    </template>
    <template v-else>
      <div class="prompt-line question">{{ request.question }}</div>
      <template v-if="!prompt.resolved">
        <el-checkbox-group v-if="request.options?.length && request.multi_select" v-model="selectedMany">
          <el-checkbox v-for="option in request.options" :key="option" :value="option">{{ option }}</el-checkbox>
        </el-checkbox-group>
        <el-radio-group v-else-if="request.options?.length" v-model="selectedOne">
          <el-radio v-for="option in request.options" :key="option" :value="option">{{ option }}</el-radio>
        </el-radio-group>
        <div v-for="field in request.fields || []" :key="field.name" class="prompt-field">
          <span class="field-label">{{ field.label || field.name }}</span>
          <el-select v-if="field.options?.length" v-model="values[field.name]" size="small" :multiple="field.type === 'multiselect'">
            <el-option v-for="option in field.options" :key="option" :label="option" :value="option" />
          </el-select>
          <el-input-number v-else-if="field.type === 'number'" v-model="values[field.name] as number" size="small" />
          <el-input v-else v-model="values[field.name] as string" size="small" />
        </div>
        <el-input
          v-if="showFreeText"
          v-model="freeText"
          type="textarea"
          :rows="2"
          resize="none"
          :placeholder="request.options?.length ? '补充说明（可选）' : '输入你的回答'" />
        <div class="prompt-actions">
          <el-button size="small" :loading="submitting" @click="submit({ declined: true })">不回答</el-button>
          <el-button size="small" type="primary" :loading="submitting" @click="submitAnswer">提交</el-button>
        </div>
      </template>
    </template>
    <div v-if="prompt.resolved" class="prompt-done">已处理</div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, type PropType } from 'vue';
import { WarningFilled } from '@element-plus/icons-vue';
import type { AskUserRequest } from '@/api/bot/chatTypes';
import type { BotPrompt } from '@/utils/botTurn';

const props = defineProps({
  prompt: { type: Object as PropType<BotPrompt>, required: true },
  source: { type: String, default: '' },
  submitting: { type: Boolean, default: false }
});

const emit = defineEmits<{ (e: 'resolve', prompt: BotPrompt, response: Record<string, unknown>): void }>();

const isApproval = computed(() => props.prompt.kind === 'tool_approval');
const request = computed<AskUserRequest>(() => props.prompt.request || {});
const showFreeText = computed(() => !request.value.fields?.length && (!request.value.options?.length || request.value.allow_free_text));
const selectedOne = ref('');
const selectedMany = ref<string[]>([]);
const freeText = ref('');
const values = reactive<Record<string, unknown>>({});

const submit = (response: Record<string, unknown>) => emit('resolve', props.prompt, response);

const submitAnswer = () => {
  const response: Record<string, unknown> = {};
  if (request.value.options?.length) {
    const selected = request.value.multi_select ? selectedMany.value : selectedOne.value ? [selectedOne.value] : [];
    if (selected.length) response.selected = selected;
  }
  if (request.value.fields?.length) response.values = { ...values };
  if (freeText.value.trim()) response.text = freeText.value.trim();
  submit(response);
};
</script>

<style scoped lang="scss">
.bot-prompt-card {
  margin: 8px 0;
  padding: 10px 12px;
  border: 1px solid var(--im-color-warning);
  border-radius: 6px;
  background: #fffaf0;

  &.resolved {
    border-color: rgba(0, 0, 0, 0.08);
    background: #fafafa;
  }

  .prompt-head {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--im-color-warning);
    font-weight: 600;

    .prompt-source {
      color: var(--im-text-color-light);
      font-weight: normal;
      font-size: var(--im-font-size-small);
    }
  }

  .prompt-line {
    margin-top: 6px;
    white-space: pre-wrap;
    word-break: break-word;

    &.question {
      font-weight: 500;
    }
  }

  .prompt-args {
    margin: 6px 0 0;
    padding: 6px 8px;
    max-height: 160px;
    overflow: auto;
    background: rgba(0, 0, 0, 0.04);
    border-radius: 4px;
    font-size: 12px;
    white-space: pre-wrap;
    word-break: break-all;
  }

  .prompt-field {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 6px;

    .field-label {
      width: 90px;
      flex-shrink: 0;
      color: var(--im-text-color-light);
    }
  }

  .el-textarea {
    margin-top: 6px;
  }

  .prompt-actions {
    margin-top: 8px;
    text-align: right;
  }

  .prompt-done {
    margin-top: 6px;
    color: var(--im-text-color-light);
    font-size: var(--im-font-size-small);
  }
}
</style>
