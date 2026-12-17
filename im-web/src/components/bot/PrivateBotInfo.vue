<template>
  <div class="bot-detail">
    <div class="header">
      <div class="nick-name">{{ bot.name }}</div>
    </div>
    <div class="bot-card">
      <div class="avatar-section">
        <HeadImage :id="bot.id" :size="120" :name="bot.name" :url="bot.avatar || undefined" />
      </div>
      <div class="name-header">
        <h2 class="bot-name">{{ bot.name }}</h2>
        <span class="private-tag">私有模型</span>
      </div>
      <div class="info-item-list">
        <div class="info-item">
          <span class="info-label">空间模式</span>
          <span class="info-value">独立私有空间（仅外网通用模型，不共享企业知识库/智能体）</span>
        </div>
        <div class="info-item">
          <span class="info-label">模型标识</span>
          <span class="info-value">{{ bot.modelName }}</span>
        </div>
        <div class="info-item">
          <span class="info-label">接口地址</span>
          <span class="info-value">{{ bot.baseUrl }}</span>
        </div>
        <div class="info-item">
          <span class="info-label">API Key</span>
          <span class="info-value">{{ bot.apiKeyMask }}</span>
        </div>
        <div class="info-item">
          <span class="info-label">Temperature</span>
          <span class="info-value">{{ bot.temperature }}</span>
        </div>
        <div class="info-item">
          <span class="info-label">系统提示词</span>
          <span v-if="bot.systemPrompt" class="info-value">{{ bot.systemPrompt }}</span>
          <span v-else class="info-value light-text">未设置</span>
        </div>
      </div>
      <div class="actions">
        <el-button type="primary" :icon="ChatDotRound" @click="onChat">发消息</el-button>
        <el-button :loading="testing" :icon="Connection" @click="onTest">测试连通性</el-button>
        <el-button :icon="Edit" @click="emit('edit', bot)">编辑配置</el-button>
        <el-button type="danger" plain :icon="Delete" @click="onDelete">删除</el-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { ChatDotRound, Connection, Delete, Edit } from '@element-plus/icons-vue';
import HeadImage from '@/components/common/HeadImage.vue';
import { deletePrivateBot, testPrivateBot, type PrivateBotVO } from '@/api/bot/privateBot';
import { privateBotConversationKey, usePrivateBotStore } from '@/stores/privateBot';
import { useChatStore } from '@/stores/chat';

const props = defineProps<{
  bot: PrivateBotVO;
}>();

const emit = defineEmits<{
  (e: 'edit', bot: PrivateBotVO): void;
  (e: 'deleted', botId: number): void;
}>();

const router = useRouter();
const privateBotStore = usePrivateBotStore();
const chatStore = useChatStore();
const testing = ref(false);

const onChat = () => {
  chatStore.setActive(privateBotConversationKey(props.bot.id));
  privateBotStore.open(props.bot.id);
  void router.push('/home/chat');
};

const onTest = async () => {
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

const onDelete = async () => {
  try {
    await ElMessageBox.confirm(`确认删除私有模型「${props.bot.name}」及其所有私有对话记录？`, '删除私有模型', {
      confirmButtonText: '确认删除',
      cancelButtonText: '取消',
      type: 'warning'
    });
    await deletePrivateBot(props.bot.id);
    privateBotStore.removeBotLocal(props.bot.id);
    ElMessage.success('已删除');
    emit('deleted', props.bot.id);
  } catch {
    // 用户取消
  }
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
    max-width: 620px;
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
      display: flex;
      justify-content: center;
      flex-wrap: wrap;
      gap: 10px;
    }
  }
}

.private-tag {
  padding: 0 8px;
  border-radius: 4px;
  font-size: 12px;
  line-height: 20px;
  color: #b45309;
  background: #fef3c7;
}
</style>
