<template>
  <div class="bot-chat-box">
    <el-container v-if="bot">
      <el-header height="60px">
        <div class="title">
          <span>{{ bot.displayName }}</span>
          <span class="bot-tag">Bot</span>
          <span v-if="topicTitle" class="topic-title">{{ topicTitle }}</span>
        </div>
        <div class="header-actions">
          <el-button text :icon="Plus" :disabled="streaming" @click="onNewTopic">新话题</el-button>
          <el-button text :icon="Clock" @click="topicDrawer = true">历史话题</el-button>
        </div>
      </el-header>
      <el-main class="bot-main">
        <div ref="scrollRef" class="bot-scroll" @scroll="onScroll">
          <div v-if="loadingHistory" class="tip">
            <el-icon class="is-loading"><Loading /></el-icon>
            <span>加载中...</span>
          </div>
          <div v-else-if="!turns.length" class="tip empty">
            <div>向 {{ bot.displayName }} 提问。</div>
            <div v-if="bot.description" class="description">{{ bot.description }}</div>
          </div>
          <BotTurnItem
            v-for="(turn, index) in turns"
            :key="turn.localId"
            :turn="turn"
            :bot="bot"
            :mine="mine"
            :retryable="index === turns.length - 1 && !streaming"
            :submitting-prompt="submittingPrompt"
            @resolve="onResolve"
            @retry="onRetry" />
        </div>
      </el-main>
      <el-footer height="150px" class="bot-footer">
        <el-input
          v-model="draft"
          type="textarea"
          :rows="4"
          resize="none"
          maxlength="8000"
          :placeholder="`发消息给 ${bot.displayName}，Enter 换行，Shift + Enter 发送`"
          @keydown.enter.shift.exact.prevent="onSend" />
        <div class="footer-actions">
          <el-button v-if="streaming" :icon="VideoPause" @click="onStop">停止</el-button>
          <el-button v-else type="primary" :icon="Promotion" :disabled="!draft.trim()" @click="onSend">发送</el-button>
        </div>
      </el-footer>
    </el-container>
    <div v-else class="tip empty">你已不是该空间的成员</div>
    <BotTopicDrawer
      v-model="topicDrawer"
      :tenant-id="tenantId"
      :active-session-id="sessionId || ''"
      @select="onSelectTopic"
      @deleted="onTopicDeleted" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { ElMessage } from 'element-plus';
import { Clock, Loading, Plus, Promotion, VideoPause } from '@element-plus/icons-vue';
import BotTurnItem from '@/components/bot/chat/BotTurnItem.vue';
import BotTopicDrawer from '@/components/bot/chat/BotTopicDrawer.vue';
import { BotStreamError, continueStream, createTopic, loadTopicMessages, resolvePrompt, stopAnswer, streamChat } from '@/api/bot/chat';
import type { WkStreamEvent } from '@/api/bot/chatTypes';
import { useBotStore } from '@/stores/bot';
import { useBotChatStore } from '@/stores/botChat';
import { useUserStore } from '@/stores/user';
import { answerText, applyEvent, fromHistory, newAssistantTurn, newUserTurn, type BotPrompt, type BotTurn } from '@/utils/botTurn';

const props = defineProps({
  tenantId: { type: Number, required: true }
});

const RESUME_ATTEMPTS = 20;
const RESUME_INTERVAL = 500;

const botStore = useBotStore();
const botChat = useBotChatStore();
const { userInfo: mine } = storeToRefs(useUserStore());

const bot = computed(() => botStore.findBot(props.tenantId));
const sessionId = computed(() => botChat.states.find((s) => s.tenantId === props.tenantId)?.sessionId);
const turns = ref<BotTurn[]>([]);
const draft = ref('');
const topicTitle = ref('');
const loadingHistory = ref(false);
const topicDrawer = ref(false);
const submittingPrompt = ref('');
const scrollRef = ref<HTMLElement>();
const stickToBottom = ref(true);
let controller: AbortController | undefined;
let generation = 0;
// 发送首条消息时新建的话题，不需要重新加载历史
let ownSessionId: string | undefined;

const streaming = computed(() => turns.value.some((t) => t.role === 'assistant' && t.status === 'streaming'));

const scrollToBottom = (force = false) => {
  if (!force && !stickToBottom.value) return;
  void nextTick(() => {
    const el = scrollRef.value;
    if (el) el.scrollTop = el.scrollHeight;
  });
};

const onScroll = () => {
  const el = scrollRef.value;
  if (el) stickToBottom.value = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
};

const abortStream = () => {
  controller?.abort();
  controller = undefined;
};

/** 把事件流应用到 turns 中的回答（通过响应式代理修改） */
type StreamOpener = (signal: AbortSignal, onEvent: (event: WkStreamEvent) => void) => Promise<void>;

const runStream = async (turn: BotTurn, open: StreamOpener) => {
  const current = generation;
  abortStream();
  const own = new AbortController();
  controller = own;
  const onEvent = (event: WkStreamEvent) => {
    if (current !== generation) return;
    const title = applyEvent(turn, event);
    if (title) topicTitle.value = title;
    scrollToBottom();
  };
  try {
    await open(own.signal, onEvent);
    if (current === generation && turn.status === 'streaming') {
      turn.status = 'error';
      turn.error = '连接已断开，回答可能仍在后台生成，可稍后在历史话题中查看';
    }
  } catch (e) {
    if (own.signal.aborted || current !== generation) return;
    throw e;
  } finally {
    if (controller === own) controller = undefined;
  }
};

const loadHistory = async (sid: string | undefined) => {
  const current = ++generation;
  abortStream();
  turns.value = [];
  topicTitle.value = '';
  if (!sid) return;
  loadingHistory.value = true;
  try {
    const result = await loadTopicMessages(props.tenantId, sid);
    if (current !== generation) return;
    turns.value = (result.data || [])
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map(fromHistory)
      .sort((a, b) => a.createdAt - b.createdAt);
  } catch {
    if (current === generation) turns.value = [];
  } finally {
    if (current === generation) loadingHistory.value = false;
  }
  scrollToBottom(true);
  const last = turns.value[turns.value.length - 1];
  if (last && last.role === 'assistant' && last.status === 'streaming' && last.messageId) {
    last.answers = [];
    attachLive(last, sid, last.messageId);
  }
};

/** 接入仍在进行的回答，事件按顺序应用到这一轮 */
const attachLive = (turn: BotTurn, sid: string, messageId: string) => {
  void runStream(turn, (signal, onEvent) => continueStream(props.tenantId, sid, messageId, undefined, { signal, onEvent })).catch((e: unknown) => {
    turn.status = 'error';
    turn.error = e instanceof Error ? e.message : '接入回答失败';
  });
};

const ensureSession = async (): Promise<string> => {
  if (sessionId.value) return sessionId.value;
  const created = await createTopic(props.tenantId);
  ownSessionId = created.data.id;
  botChat.setSession(props.tenantId, created.data.id);
  return created.data.id;
};

const send = async (query: string) => {
  let sid: string;
  try {
    sid = await ensureSession();
  } catch {
    return;
  }
  turns.value.push(newUserTurn(query));
  turns.value.push(newAssistantTurn());
  const userTurn = turns.value[turns.value.length - 2];
  const turn = turns.value[turns.value.length - 1];
  botChat.touch(props.tenantId, query);
  stickToBottom.value = true;
  scrollToBottom(true);
  try {
    await runStream(turn, (signal, onEvent) => streamChat(props.tenantId, sid, { query }, { signal, onEvent }));
  } catch (e) {
    const message = e instanceof Error ? e.message : '发送失败';
    if (e instanceof BotStreamError && e.code === 422) {
      turns.value = turns.value.filter((t) => t !== turn && t !== userTurn);
      draft.value = query;
      ElMessage.error(message);
      return;
    }
    turn.status = 'error';
    turn.error = message;
  }
  const answer = answerText(turn);
  if (answer) botChat.touch(props.tenantId, answer);
};

const onSend = () => {
  const query = draft.value.trim();
  if (!query || streaming.value || !bot.value) return;
  draft.value = '';
  void send(query);
};

const onRetry = (turn: BotTurn) => {
  const index = turns.value.indexOf(turn);
  const question = index > 0 ? turns.value[index - 1] : undefined;
  if (!question || question.role !== 'user') return;
  turns.value.splice(index - 1, 2);
  void send(question.content);
};

const onStop = async () => {
  const turn = [...turns.value].reverse().find((t) => t.role === 'assistant' && t.status === 'streaming');
  if (!turn) return;
  if (turn.messageId && sessionId.value) {
    try {
      await stopAnswer(props.tenantId, sessionId.value, turn.messageId);
      return;
    } catch {
      // 停止失败时直接断开
    }
  }
  abortStream();
  turn.status = 'stopped';
};

const onResolve = async (turn: BotTurn, prompt: BotPrompt, response: Record<string, unknown>) => {
  const sid = sessionId.value;
  if (!sid) return;
  submittingPrompt.value = prompt.pendingId;
  try {
    const result = await resolvePrompt(props.tenantId, sid, prompt.pendingId, prompt.kind, response);
    prompt.resolved = true;
    if (result?.resumed && turn.messageId && turn.status !== 'streaming') {
      turn.status = 'streaming';
      await resumeTurn(turn, sid, turn.messageId, prompt.pendingId);
    }
  } catch {
    // 请求层已提示
  } finally {
    submittingPrompt.value = '';
  }
};

/** 审批后恢复的回答可能稍后才就绪，短暂重试接入 */
const resumeTurn = async (turn: BotTurn, sid: string, messageId: string, pendingId: string) => {
  for (let attempt = 0; attempt < RESUME_ATTEMPTS; attempt++) {
    try {
      await runStream(turn, (signal, onEvent) => continueStream(props.tenantId, sid, messageId, pendingId, { signal, onEvent }));
      return;
    } catch (e) {
      if (!(e instanceof BotStreamError) || ![404, 409].includes(e.code)) {
        turn.status = 'error';
        turn.error = e instanceof Error ? e.message : '恢复回答失败';
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, RESUME_INTERVAL));
    }
  }
  turn.status = 'error';
  turn.error = '回答恢复超时，请稍后在历史话题中查看';
};

const onNewTopic = () => {
  botChat.setSession(props.tenantId, undefined);
};

const onSelectTopic = (sid: string) => {
  topicDrawer.value = false;
  botChat.setSession(props.tenantId, sid);
};

const onTopicDeleted = (sid: string) => {
  if (sid === sessionId.value) botChat.setSession(props.tenantId, undefined);
};

watch(
  () => [props.tenantId, sessionId.value] as const,
  ([, sid]) => {
    if (sid && sid === ownSessionId) {
      ownSessionId = undefined;
      return;
    }
    void loadHistory(sid);
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  generation++;
  abortStream();
});
</script>

<style scoped lang="scss">
.bot-chat-box {
  flex: 1;
  display: flex;
  min-width: 0;
  background: #f7f8fa;

  > .el-container {
    height: 100%;
  }

  .el-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 12px;
    border-bottom: var(--im-border);
    background: #fff;

    .title {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      font-size: var(--im-font-size-larger);

      .topic-title {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--im-text-color-light);
        font-size: var(--im-font-size);
      }
    }
  }

  .bot-main {
    padding: 0;

    .bot-scroll {
      height: 100%;
      overflow-y: auto;
      padding: 8px 0;
    }
  }

  .tip {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 20px;
    color: var(--im-text-color-light);

    &.empty {
      flex-direction: column;
      margin: auto;
      padding-top: 80px;
    }

    .description {
      max-width: 480px;
      white-space: pre-wrap;
      text-align: center;
      font-size: var(--im-font-size-small);
    }
  }

  .bot-footer {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px 12px;
    border-top: var(--im-border);
    background: #fff;

    .footer-actions {
      text-align: right;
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
