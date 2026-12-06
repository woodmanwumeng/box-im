<template>
  <div class="space-manage">
    <div class="manage-header">
      <el-button link :icon="ArrowLeft" @click="goBack">{{ '返回' }}</el-button>
      <span class="manage-title">{{ `管理空间 - ${spaceName}` }}</span>
      <el-radio-group v-model="activePage" size="small" class="page-tabs">
        <el-radio-button v-for="page in PAGES" :key="page.value" :value="page.value">{{ page.label }}</el-radio-button>
      </el-radio-group>
      <div class="header-actions">
        <template v-if="canConfigure">
          <el-button size="small" @click="profileVisible = true">{{ 'Bot 资料' }}</el-button>
          <el-button size="small" @click="coordinatorVisible = true">{{ '委派配置' }}</el-button>
        </template>
        <el-button size="small" :icon="Refresh" @click="reload(activePage)">{{ '刷新' }}</el-button>
      </div>
    </div>
    <div class="manage-body">
      <template v-for="page in PAGES" :key="page.value">
        <iframe
          v-if="frames[page.value]"
          v-show="activePage === page.value"
          :ref="(el) => setFrame(page.value, el as HTMLIFrameElement | null)"
          :src="frames[page.value]"
          class="manage-frame"
          :title="page.label"
          @load="onFrameLoad(page.value)" />
      </template>
      <div v-if="loading" v-loading="true" class="frame-loading" />
      <el-result v-else-if="error" icon="warning" :title="'无法打开管理页'" :sub-title="error">
        <template #extra>
          <el-button type="primary" @click="reload(activePage)">{{ '重试' }}</el-button>
        </template>
      </el-result>
    </div>
    <BotProfileDrawer v-model="profileVisible" :tenant-id="tenantId" :name="spaceName" @changed="onProfileChanged" />
    <CoordinatorDrawer v-model="coordinatorVisible" :tenant-id="tenantId" :name="spaceName" />
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeft, Refresh } from '@element-plus/icons-vue';
import BotProfileDrawer from '@/components/bot/BotProfileDrawer.vue';
import CoordinatorDrawer from '@/components/bot/CoordinatorDrawer.vue';
import type { EmbeddedPage } from '@/api/bot/types';
import { useBotStore } from '@/stores/bot';
import { useUserStore } from '@/stores/user';
import { EMBED_THEME_MESSAGE, embeddedFrameUrl } from '@/utils/weknoraEmbed';
import { trackActivity } from '@/utils/idle';

const PAGES: { value: EmbeddedPage; label: string }[] = [
  { value: 'knowledge-bases', label: '知识库' },
  { value: 'agents', label: '智能体' },
  { value: 'toolbox', label: '工具箱' }
];

const route = useRoute();
const router = useRouter();
const botStore = useBotStore();
const userStore = useUserStore();

const tenantId = computed(() => Number(route.params.tenantId));
const bot = computed(() => botStore.findBot(tenantId.value));
const spaceName = computed(() => bot.value?.displayName || (route.query.name as string) || `空间 ${tenantId.value}`);
const canConfigure = computed(() => userStore.isPlatformAdmin || bot.value?.role === 'owner' || bot.value?.role === 'admin');

const activePage = ref<EmbeddedPage>('knowledge-bases');
const frames = reactive<Partial<Record<EmbeddedPage, string>>>({});
const frameElements: Partial<Record<EmbeddedPage, HTMLIFrameElement>> = {};
const loading = ref(false);
const error = ref('');
const profileVisible = ref(false);
const coordinatorVisible = ref(false);

const setFrame = (page: EmbeddedPage, el: HTMLIFrameElement | null) => {
  if (el) {
    frameElements[page] = el;
  } else {
    delete frameElements[page];
  }
};

const open = async (page: EmbeddedPage) => {
  if (frames[page] || !Number.isFinite(tenantId.value) || tenantId.value <= 0) {
    return;
  }
  loading.value = true;
  error.value = '';
  try {
    frames[page] = await embeddedFrameUrl(tenantId.value, page);
  } catch (e) {
    error.value = (e as { message?: string })?.message || '请稍后重试';
  } finally {
    loading.value = false;
  }
};

const reload = (page: EmbeddedPage) => {
  delete frames[page];
  void open(page);
};

const onFrameLoad = (page: EmbeddedPage) => {
  const frameWindow = frameElements[page]?.contentWindow;
  frameWindow?.postMessage({ type: EMBED_THEME_MESSAGE, mode: 'light' }, window.location.origin);
  trackActivity(frameWindow);
};

const onProfileChanged = () => {
  void botStore.loadBots().catch(() => undefined);
};

const goBack = () => {
  if (window.history.length > 1) {
    router.back();
  } else {
    void router.push('/home/friend');
  }
};

watch(activePage, (page) => void open(page));
watch(
  tenantId,
  () => {
    (Object.keys(frames) as EmbeddedPage[]).forEach((page) => delete frames[page]);
    activePage.value = 'knowledge-bases';
    void open(activePage.value);
  },
  { immediate: true }
);
</script>

<style lang="scss" scoped>
.space-manage {
  height: 100%;
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: #fcfdff;

  .manage-header {
    display: flex;
    align-items: center;
    gap: 12px;
    height: 50px;
    padding: 0 16px;
    border-bottom: var(--im-border);

    .manage-title {
      font-size: var(--im-font-size-larger);
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .header-actions {
      margin-left: auto;
      display: flex;
      gap: 8px;
    }
  }

  .manage-body {
    position: relative;
    flex: 1;
    min-height: 0;

    .manage-frame {
      width: 100%;
      height: 100%;
      border: none;
      display: block;
    }

    .frame-loading {
      position: absolute;
      inset: 0;
    }
  }
}
</style>
