<template>
  <div class="embed-bot-page" :data-theme="theme">
    <div v-if="status === 'loading'" class="embed-state">
      <el-icon class="is-loading" :size="24"><Loading /></el-icon>
      <span>{{ statusText }}</span>
    </div>
    <div v-else-if="status === 'error'" class="embed-state error">
      <span>{{ errorMessage }}</span>
    </div>
    <BotChatBox v-else :tenant-id="tenantId" :prefill="prefillText" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Loading } from '@element-plus/icons-vue';
import BotChatBox from '@/components/bot/chat/BotChatBox.vue';
import { useBotStore } from '@/stores/bot';
import { redeemEmbedCode, setEmbedMode, startEmbedHandshake } from '@/utils/embedAuth';

const route = useRoute();
const router = useRouter();
const botStore = useBotStore();

const tenantId = computed(() => Number(route.params.tenantId));
const status = ref<'loading' | 'ready' | 'error'>('loading');
const statusText = ref('正在连接智能体...');
const errorMessage = ref('');
const theme = ref<'light' | 'dark'>('light');
const prefillText = ref('');

let stopHandshake: (() => void) | undefined;

const initBotSession = async () => {
  try {
    status.value = 'loading';
    statusText.value = '正在加载空间权限...';
    await botStore.loadBots();
    if (!botStore.findBot(tenantId.value)) {
      status.value = 'error';
      errorMessage.value = '您暂无该 Bot 空间访问权限，请联系管理员';
      return;
    }
    status.value = 'ready';
  } catch (e) {
    status.value = 'error';
    errorMessage.value = e instanceof Error ? e.message : '加载 Bot 失败，请稍后重试';
  }
};

onMounted(async () => {
  setEmbedMode(true);
  const code = typeof route.query.code === 'string' ? route.query.code.trim() : '';

  if (code) {
    // 新窗口打开：先消费一次性 code 换取 accessToken，并立即擦除地址栏里的 code
    try {
      statusText.value = '正在验证身份...';
      await redeemEmbedCode(code);
      await router.replace({ path: route.path });
      await initBotSession();
    } catch (e) {
      status.value = 'error';
      errorMessage.value = e instanceof Error ? e.message : '授权码无效或已过期，请从业务系统重新打开';
    }
    return;
  }

  if (window.parent === window) {
    status.value = 'error';
    errorMessage.value = '缺少认证信息，请从业务系统打开此页面';
    return;
  }

  // iframe 模式：通过 postMessage 与宿主页面握手注入令牌
  statusText.value = '正在等待业务系统认证...';
  stopHandshake = startEmbedHandshake(tenantId.value, {
    onAuth: async (payload) => {
      if (payload.theme) theme.value = payload.theme;
      if (payload.prefill) prefillText.value = payload.prefill;
      if (status.value !== 'ready') {
        await initBotSession();
      }
    },
    onTheme: (nextTheme) => {
      theme.value = nextTheme;
    },
    onPrefill: (query) => {
      prefillText.value = query;
    },
    onSessionExpired: () => {
      status.value = 'error';
      errorMessage.value = '会话已过期，请从业务系统重新打开';
    }
  });
});

onBeforeUnmount(() => {
  stopHandshake?.();
  botStore.clear();
  setEmbedMode(false);
});
</script>

<style scoped lang="scss">
.embed-bot-page {
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background: var(--el-bg-color, #ffffff);

  &[data-theme='dark'] {
    background: #141414;
    color: #e5eaf3;
  }

  :deep(.bot-chat-box) {
    flex: 1;
    height: 100%;
    min-height: 0;
  }
}

.embed-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: var(--el-text-color-secondary, #606266);
  font-size: 14px;

  &.error {
    color: var(--el-color-danger, #f56c6c);
  }
}
</style>
