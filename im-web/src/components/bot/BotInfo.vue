<template>
  <div class="bot-detail">
    <div class="header">
      <div class="nick-name">{{ bot.displayName }}</div>
    </div>
    <div class="bot-card">
      <div class="avatar-section">
        <HeadImage :id="bot.tenantId" :size="120" :name="bot.displayName" :url="bot.avatar || undefined" />
      </div>
      <div class="name-header">
        <h2 class="bot-name">{{ bot.displayName }}</h2>
        <span class="bot-tag">Bot</span>
      </div>
      <div class="info-item-list">
        <div class="info-item">
          <span class="info-label">{{ '用户名(ID)' }}</span>
          <span class="info-value">{{ bot.handle }}</span>
        </div>
        <div class="info-item">
          <span class="info-label">{{ '昵称' }}</span>
          <span class="info-value">{{ bot.displayName }}</span>
        </div>
        <div class="info-item">
          <span class="info-label">{{ '角色' }}</span>
          <span class="info-value">{{ bot.roleName }}</span>
        </div>
        <div class="info-item">
          <span class="info-label">{{ '设定' }}</span>
          <span v-if="bot.description" class="info-value">{{ bot.description }}</span>
          <span v-else class="info-value light-text">{{ '暂无设定' }}</span>
        </div>
        <div class="info-item">
          <span class="info-label">{{ '我的空间角色' }}</span>
          <span class="info-value">{{ roleLabel }}</span>
        </div>
      </div>
      <div class="actions">
        <el-button type="primary" :icon="ChatDotRound" @click="onChat">发消息</el-button>
        <el-button v-if="canManage" :icon="Setting" @click="onManage">管理空间</el-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, type PropType } from 'vue';
import { useRouter } from 'vue-router';
import { ChatDotRound, Setting } from '@element-plus/icons-vue';
import HeadImage from '@/components/common/HeadImage.vue';
import { botConversationKey, useBotChatStore } from '@/stores/botChat';
import { useChatStore } from '@/stores/chat';
import type { BotVO } from '@/api/bot/types';
import { SPACE_ROLE_LABELS } from '@/utils/spaceRole';
import { useUserStore } from '@/stores/user';

const props = defineProps({
  bot: {
    type: Object as PropType<BotVO>,
    required: true
  }
});

const router = useRouter();
const botChatStore = useBotChatStore();
const chatStore = useChatStore();

const roleLabel = computed(() => SPACE_ROLE_LABELS[props.bot.role] ?? props.bot.role);
const userStore = useUserStore();
// 知识库、智能体等管理页面的最终权限由 WeKnora 判定，这里只决定是否显示入口
const canManage = computed(() => userStore.isPlatformAdmin || props.bot.role === 'owner' || props.bot.role === 'admin');

const onManage = () => {
  void router.push({ name: 'SpaceManage', params: { tenantId: props.bot.tenantId } });
};

const onChat = () => {
  chatStore.setActive(botConversationKey(props.bot.tenantId));
  botChatStore.open(props.bot.tenantId);
  void router.push('/home/chat');
};
</script>

<style scoped lang="scss">
.bot-detail {
  flex: 1;
  display: flex;
  flex-direction: column;
  background: #fcfdff;

  .header {
    height: 60px;
    display: flex;
    align-items: center;
    padding: 0 12px;

    .nick-name {
      font-size: var(--im-font-size-larger);
    }
  }

  .bot-card {
    max-width: 600px;
    width: 100%;
    margin: 20px auto;
    padding: 10px 20px;

    .avatar-section {
      text-align: center;
      margin-bottom: 20px;
    }

    .name-header {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 25px;
      padding-bottom: 15px;
      border-bottom: 1px solid rgba(0, 0, 0, 0.06);

      .bot-name {
        margin: 0;
        font-size: 24px;
        font-weight: 600;
      }
    }

    .info-item {
      display: flex;
      align-items: flex-start;
      padding: 10px 0;

      .info-label {
        width: 120px;
        flex-shrink: 0;
        color: var(--im-text-color-light);
      }

      .info-value {
        flex: 1;
        white-space: pre-wrap;
        word-break: break-word;
      }

      .light-text {
        color: var(--im-text-color-light);
      }
    }

    .actions {
      margin-top: 30px;
      text-align: center;
    }
  }
}

.bot-tag {
  padding: 0 6px;
  border-radius: 4px;
  font-size: 12px;
  line-height: 20px;
  color: var(--im-color-primary);
  background: var(--im-background-active);
}
</style>
