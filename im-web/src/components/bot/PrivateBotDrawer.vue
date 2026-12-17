<template>
  <el-drawer
    v-model="visible"
    :title="isEdit ? '编辑私有Bot' : '添加私有Bot'"
    size="640px"
    destroy-on-close
    append-to-body>
    <el-alert
      type="info"
      :closable="false"
      show-icon
      class="isolation-alert"
      title="独立空间说明"
      description="私有模型拥有完全独立的对话空间，仅调用您配置的外网大模型，不会共享或访问任何企业空间的知识库、智能体或内部工具；对话内容仍受安全审计与敏感词风控保护。" />

    <div class="preset-bar">
      <span class="preset-label">快速预设：</span>
      <el-button
        v-for="preset in PRESETS"
        :key="preset.label"
        size="small"
        plain
        @click="applyPreset(preset)">
        {{ preset.label }}
      </el-button>
    </div>

    <el-form ref="formRef" :model="form" :rules="rules" label-position="top" class="bot-form">
      <el-form-item label="名称" prop="name">
        <el-input v-model="form.name" maxlength="64" placeholder="例如：我的 DeepSeek 助手" />
      </el-form-item>

      <el-form-item label="API Base URL（OpenAI 兼容接口）" prop="baseUrl">
        <el-input v-model="form.baseUrl" maxlength="512" placeholder="https://api.deepseek.com/v1" />
      </el-form-item>

      <el-form-item label="模型标识（Model）" prop="modelName">
        <el-input v-model="form.modelName" maxlength="128" placeholder="例如：deepseek-chat / qwen-plus / gpt-4o-mini" />
      </el-form-item>

      <el-form-item :label="isEdit ? 'API Key（留空则保持原 Key 不变）' : 'API Key'" prop="apiKey">
        <el-input
          v-model="form.apiKey"
          type="password"
          show-password
          autocomplete="new-password"
          :placeholder="isEdit && bot?.apiKeyMask ? `当前已保存：${bot.apiKeyMask}` : 'sk-...'" />
      </el-form-item>

      <el-form-item label="系统提示词（可选）" prop="systemPrompt">
        <el-input
          v-model="form.systemPrompt"
          type="textarea"
          :rows="3"
          maxlength="2000"
          show-word-limit
          placeholder="可选，设定助手的回答风格或角色" />
      </el-form-item>

      <el-form-item label="Temperature（采样温度）" prop="temperature">
        <div class="temp-row">
          <el-slider v-model="form.temperature" :min="0" :max="2" :step="0.1" style="flex: 1" />
          <span class="temp-val">{{ form.temperature.toFixed(1) }}</span>
        </div>
      </el-form-item>
    </el-form>

    <template #footer>
      <div class="drawer-footer">
        <el-button v-if="isEdit && bot" :loading="testing" @click="onTest">测试连通性</el-button>
        <div class="spacer" />
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="onSubmit">
          {{ isEdit ? '保存修改' : '创建' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import {
  createPrivateBot,
  testPrivateBot,
  updatePrivateBot,
  type PrivateBotVO
} from '@/api/bot/privateBot';
import { usePrivateBotStore } from '@/stores/privateBot';

interface ProviderPreset {
  label: string;
  baseUrl: string;
  modelName: string;
  defaultName: string;
}

const PRESETS: ProviderPreset[] = [
  { label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', modelName: 'deepseek-chat', defaultName: 'DeepSeek 私有助手' },
  { label: '通义千问', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', modelName: 'qwen-plus', defaultName: '通义千问私有助手' },
  { label: '智谱 GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', modelName: 'glm-4-flash', defaultName: '智谱 GLM 私有助手' },
  { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', modelName: 'gpt-4o-mini', defaultName: 'OpenAI 私有助手' }
];

const props = defineProps<{
  modelValue: boolean;
  bot?: PrivateBotVO;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', v: boolean): void;
  (e: 'saved', bot: PrivateBotVO): void;
}>();

const privateBotStore = usePrivateBotStore();
const formRef = ref<FormInstance>();
const saving = ref(false);
const testing = ref(false);

const visible = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v)
});

const isEdit = computed(() => !!props.bot);

const form = reactive({
  name: '',
  baseUrl: '',
  modelName: '',
  apiKey: '',
  systemPrompt: '',
  temperature: 0.7
});

const rules = computed<FormRules>(() => ({
  name: [{ required: true, message: '请输入名称', trigger: 'blur' }],
  baseUrl: [
    { required: true, message: '请输入 API Base URL', trigger: 'blur' },
    {
      validator: (_r, val: string, cb) => {
        if (!val || (!val.startsWith('https://') && !val.startsWith('http://'))) {
          cb(new Error('必须以 https:// 或 http:// 开头'));
          return;
        }
        cb();
      },
      trigger: 'blur'
    }
  ],
  modelName: [{ required: true, message: '请输入模型标识', trigger: 'blur' }],
  apiKey: isEdit.value ? [] : [{ required: true, message: '请输入 API Key', trigger: 'blur' }]
}));

watch(
  () => [props.modelValue, props.bot] as const,
  ([open, b]) => {
    if (!open) return;
    if (b) {
      form.name = b.name;
      form.baseUrl = b.baseUrl;
      form.modelName = b.modelName;
      form.apiKey = '';
      form.systemPrompt = b.systemPrompt || '';
      form.temperature = typeof b.temperature === 'number' ? b.temperature : 0.7;
    } else {
      form.name = '';
      form.baseUrl = '';
      form.modelName = '';
      form.apiKey = '';
      form.systemPrompt = '';
      form.temperature = 0.7;
    }
  },
  { immediate: true }
);

const applyPreset = (preset: ProviderPreset) => {
  if (!form.name) form.name = preset.defaultName;
  form.baseUrl = preset.baseUrl;
  form.modelName = preset.modelName;
};

const onSubmit = async () => {
  const valid = await formRef.value?.validate().catch(() => false);
  if (!valid) return;
  saving.value = true;
  try {
    let saved: PrivateBotVO;
    if (isEdit.value && props.bot) {
      saved = await updatePrivateBot(props.bot.id, {
        name: form.name.trim(),
        baseUrl: form.baseUrl.trim(),
        modelName: form.modelName.trim(),
        apiKey: form.apiKey.trim() || undefined,
        systemPrompt: form.systemPrompt.trim(),
        temperature: form.temperature
      });
      ElMessage.success('私有模型配置已更新');
    } else {
      saved = await createPrivateBot({
        name: form.name.trim(),
        baseUrl: form.baseUrl.trim(),
        modelName: form.modelName.trim(),
        apiKey: form.apiKey.trim(),
        systemPrompt: form.systemPrompt.trim(),
        temperature: form.temperature
      });
      ElMessage.success('私有模型 Bot 已创建');
    }
    privateBotStore.upsertBot(saved);
    emit('saved', saved);
    visible.value = false;
  } catch {
    // 拦截器已提示错误
  } finally {
    saving.value = false;
  }
};

const onTest = async () => {
  if (!props.bot) return;
  testing.value = true;
  try {
    const res = await testPrivateBot(props.bot.id);
    if (res.ok) {
      ElMessage.success(`连接成功（耗时 ${res.latencyMs}ms）`);
    } else {
      ElMessage.error(`连接失败：${res.message}`);
    }
  } catch {
    // 拦截器已提示错误
  } finally {
    testing.value = false;
  }
};
</script>

<style scoped lang="scss">
.isolation-alert {
  margin-bottom: 14px;
}

.preset-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 14px;

  .preset-label {
    font-size: 12px;
    color: var(--im-text-color-light);
  }
}

.temp-row {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;

  .temp-val {
    width: 32px;
    text-align: right;
    font-size: 13px;
    color: var(--im-text-color-light);
  }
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
