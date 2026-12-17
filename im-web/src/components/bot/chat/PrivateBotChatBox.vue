<template>
  <div class="private-bot-chat-box">
    <el-container v-if="bot">
      <el-header height="60px">
        <div class="title">
          <span>{{ bot.name }}</span>
          <span class="private-tag">私有模型</span>
          <span class="model-tag">{{ bot.modelName }}</span>
          <span v-if="topicTitle" class="topic-title">{{ topicTitle }}</span>
        </div>
        <div class="header-actions">
          <el-button text :icon="Plus" :disabled="streaming" @click="onNewTopic">新话题</el-button>
          <el-button text :icon="Clock" @click="openTopicDrawer">历史话题</el-button>
          <el-button text :icon="Setting" @click="configDrawer = true">模型配置</el-button>
        </div>
      </el-header>

      <div class="isolation-banner">
        独立私有空间 · 仅调用外网通用大模型，不共享任何企业知识库或智能体；对话受安全审计与敏感词风控保护
      </div>

      <el-main class="bot-main">
        <div ref="scrollRef" class="bot-scroll" @scroll="onScroll">
          <div v-if="loadingHistory" class="tip">
            <el-icon class="is-loading"><Loading /></el-icon>
            <span>加载中...</span>
          </div>
          <div v-else-if="!turns.length" class="tip empty">
            <div>向私有模型「{{ bot.name }}」提问。</div>
            <div class="description">当前模型：{{ bot.modelName }}</div>
          </div>
          <div v-for="(turn, index) in turns" :key="turn.localId" class="bot-turn" :class="turn.role">
            <template v-if="turn.role === 'user'">
              <div class="bubble user-bubble">{{ turn.content }}</div>
              <HeadImage :id="mine.id" :size="36" :name="mine.nickName" :url="mine.headImageThumb" />
            </template>
            <template v-else>
              <HeadImage :id="bot.id" :size="36" :name="bot.name" :url="bot.avatar || undefined" />
              <div class="assistant-body">
                <div class="assistant-name">{{ bot.name }}</div>
                <div class="bubble assistant-bubble">
                  <details v-if="turn.thinking" class="thinking">
                    <summary>思考过程</summary>
                    <div class="thinking-text">{{ turn.thinking }}</div>
                  </details>
                  <div v-if="turn.content" class="answer markdown-body" v-html="renderHtml(turn)" />
                  <div v-else-if="turn.status === 'streaming'" class="answer waiting">
                    <el-icon class="is-loading"><Loading /></el-icon>
                    <span>思考中…</span>
                  </div>
                  <div v-if="turn.status === 'stopped'" class="turn-status">已停止生成</div>
                  <div v-else-if="turn.status === 'error'" class="turn-status error">
                    <span>{{ turn.error || '回答出错' }}</span>
                    <el-button v-if="index === turns.length - 1 && !streaming" link type="primary" size="small" @click="onRetry(turn)">
                      重试
                    </el-button>
                  </div>
                </div>
              </div>
            </template>
          </div>
        </div>
      </el-main>

      <el-footer height="auto" class="bot-footer">
        <div class="composer-box" @dragover.prevent @drop.prevent="onDropFiles">
          <BotAttachmentBar
            :images="pendingImages"
            :files="pendingFiles"
            @remove-image="(id) => (pendingImages = pendingImages.filter((i) => i.id !== id))"
            @remove-file="(id) => (pendingFiles = pendingFiles.filter((f) => f.id !== id))" />
          <el-input
            v-model="draft"
            type="textarea"
            :rows="3"
            resize="none"
            maxlength="8000"
            :placeholder="`发消息给 ${bot.name}，支持粘贴图片或拖拽文件（Shift + Enter 发送）`"
            @paste="onPaste"
            @keydown.enter.shift.exact.prevent="onSend" />
          <div class="composer-bottom">
            <div class="composer-left">
              <BotAttachTriggers @pick="onPickFiles" />
              <span class="composer-tip">Enter 换行 · Shift + Enter 发送</span>
            </div>
            <button
              v-if="streaming"
              type="button"
              class="send-icon-btn stop"
              title="停止生成"
              @click="onStop">
              <el-icon><VideoPause /></el-icon>
            </button>
            <button
              v-else
              type="button"
              class="send-icon-btn"
              :disabled="!canSend"
              title="发送（Shift + Enter）"
              @click="onSend">
              <el-icon><Right /></el-icon>
            </button>
          </div>
        </div>
      </el-footer>
    </el-container>
    <div v-else class="tip empty">该私有模型不存在或已被删除</div>

    <el-drawer v-model="topicDrawer" title="私有历史话题" size="420px" append-to-body>
      <div v-if="loadingTopics" class="drawer-tip">加载中...</div>
      <div v-else-if="!sessions.length" class="drawer-tip">暂无历史话题</div>
      <div v-else class="topic-list">
        <div
          v-for="s in sessions"
          :key="s.id"
          class="topic-row"
          :class="{ active: s.id === sessionId }"
          @click="onSelectTopic(s)">
          <div class="topic-name">{{ s.title || '新话题' }}</div>
          <el-button link type="danger" size="small" @click.stop="onDeleteTopic(s)">删除</el-button>
        </div>
      </div>
    </el-drawer>

    <PrivateBotDrawer v-model="configDrawer" :bot="bot" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Clock, Loading, Plus, Right, Setting, VideoPause } from '@element-plus/icons-vue';
import HeadImage from '@/components/common/HeadImage.vue';
import PrivateBotDrawer from '@/components/bot/PrivateBotDrawer.vue';
import BotAttachmentBar from '@/components/bot/chat/BotAttachmentBar.vue';
import BotAttachTriggers from '@/components/bot/chat/BotAttachTriggers.vue';
import {
  addFilesToPending,
  formatAttachmentSummary,
  handleClipboardPaste,
  toAttachmentPayloads,
  type PendingFile,
  type PendingImage
} from '@/utils/botAttachments';
import { BotStreamError, type RiskConfirmPayload } from '@/api/bot/chat';
import {
  createPrivateSession,
  deletePrivateSession,
  listPrivateMessages,
  listPrivateSessions,
  streamPrivateChat,
  type PrivateSessionVO
} from '@/api/bot/privateBot';
import type { WkStreamEvent } from '@/api/bot/chatTypes';
import { usePrivateBotStore } from '@/stores/privateBot';
import { useUserStore } from '@/stores/user';
import { renderAnswerMarkdown } from '@/utils/markdown';

interface PrivateTurn {
  localId: string;
  role: 'user' | 'assistant';
  content: string;
  thinking: string;
  status: 'streaming' | 'done' | 'stopped' | 'error';
  error?: string;
}

const props = defineProps<{
  botId: number;
}>();

const privateBotStore = usePrivateBotStore();
const { userInfo: mine } = storeToRefs(useUserStore());

const bot = computed(() => privateBotStore.findBot(props.botId));
const sessionId = computed(() => privateBotStore.findState(props.botId)?.sessionId);

const turns = ref<PrivateTurn[]>([]);
const draft = ref('');
const pendingImages = ref<PendingImage[]>([]);
const pendingFiles = ref<PendingFile[]>([]);
const canSend = computed(() => !!(draft.value.trim() || pendingImages.value.length || pendingFiles.value.length));

const onPickFiles = (files: FileList) => {
  void addFilesToPending(files, pendingImages.value, pendingFiles.value);
};
const onPaste = (e: ClipboardEvent) => {
  void handleClipboardPaste(e, pendingImages.value, pendingFiles.value);
};
const onDropFiles = (e: DragEvent) => {
  if (e.dataTransfer?.files?.length) {
    void addFilesToPending(e.dataTransfer.files, pendingImages.value, pendingFiles.value);
  }
};
const topicTitle = ref('');
const loadingHistory = ref(false);
const topicDrawer = ref(false);
const configDrawer = ref(false);
const loadingTopics = ref(false);
const sessions = ref<PrivateSessionVO[]>([]);
const scrollRef = ref<HTMLElement>();
const stickToBottom = ref(true);

let controller: AbortController | undefined;
let generation = 0;
let seq = 0;
let ownSessionId: string | undefined;

const nextId = () => `p-${++seq}`;
const streaming = computed(() => turns.value.some((t) => t.role === 'assistant' && t.status === 'streaming'));

const renderHtml = (turn: PrivateTurn) => renderAnswerMarkdown(turn.content, turn.status === 'streaming' ? ' ▍' : '');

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

const loadHistory = async (sid: string | undefined) => {
  const current = ++generation;
  abortStream();
  if (!sid) {
    turns.value = [];
    topicTitle.value = '';
    return;
  }
  loadingHistory.value = true;
  try {
    const list = await listPrivateMessages(props.botId, sid);
    if (current !== generation) return;
    turns.value = list.map((m) => ({
      localId: `m-${m.id}`,
      role: m.role,
      content: m.content || '',
      thinking: m.thinking || '',
      status: 'done'
    }));
    scrollToBottom(true);
  } catch {
    if (current !== generation) return;
    turns.value = [];
  } finally {
    if (current === generation) loadingHistory.value = false;
  }
};

watch(
  sessionId,
  (sid) => {
    if (sid && sid === ownSessionId) {
      ownSessionId = undefined;
      return;
    }
    void loadHistory(sid);
  },
  { immediate: true }
);

const sendQuery = async (
  query: string,
  appendUser: boolean,
  confirmToken?: string,
  images: PendingImage[] = [],
  files: PendingFile[] = []
) => {
  const display = formatAttachmentSummary(images, files, query);
  let sid = sessionId.value;
  if (!sid) {
    const created = await createPrivateSession(props.botId, display.slice(0, 32));
    sid = created.id;
    topicTitle.value = created.title;
    ownSessionId = sid;
    privateBotStore.setSession(props.botId, sid);
  }
  if (appendUser) {
    turns.value.push({ localId: nextId(), role: 'user', content: display, thinking: '', status: 'done' });
  }
  const assistant: PrivateTurn = { localId: nextId(), role: 'assistant', content: '', thinking: '', status: 'streaming' };
  turns.value.push(assistant);
  const reactiveTurn = turns.value[turns.value.length - 1];
  stickToBottom.value = true;
  scrollToBottom(true);
  privateBotStore.touch(props.botId, display);

  const current = generation;
  abortStream();
  const own = new AbortController();
  controller = own;

  try {
    const att = toAttachmentPayloads(images, files);
    await streamPrivateChat(
      props.botId,
      sid,
      {
        query,
        ...att,
        ...(confirmToken ? { confirm_token: confirmToken } : {})
      },
      {
        signal: own.signal,
        onEvent: (event: WkStreamEvent) => {
          if (current !== generation) return;
          if (event.response_type === 'thinking' && event.content) {
            reactiveTurn.thinking += event.content;
          } else if (event.response_type === 'answer' && event.content) {
            reactiveTurn.content += event.content;
          } else if (event.response_type === 'complete' || event.done) {
            reactiveTurn.status = 'done';
          }
          scrollToBottom();
        }
      }
    );
    if (current === generation && reactiveTurn.status === 'streaming') {
      reactiveTurn.status = 'done';
    }
    if (reactiveTurn.content) {
      privateBotStore.touch(props.botId, reactiveTurn.content);
    }
  } catch (e) {
    if (own.signal.aborted || current !== generation) {
      reactiveTurn.status = 'stopped';
      return;
    }
    if (e instanceof BotStreamError && e.code === 428) {
      const payload = (e.data || {}) as RiskConfirmPayload;
      const idx = turns.value.indexOf(reactiveTurn);
      if (idx >= 0) turns.value.splice(idx, 1);
      if (payload.confirmToken) {
        const policies = payload.hitPolicies?.length ? `（命中策略：${payload.hitPolicies.join('、')}）` : '';
        const detail = `${payload.reason || e.message}${policies}\n\n确认后将记录审计日志并继续发送至外网私有模型，是否继续？`;
        try {
          await ElMessageBox.confirm(detail, '外网发送风险提示', {
            confirmButtonText: '确认继续发送',
            cancelButtonText: '取消',
            type: 'warning'
          });
          await sendQuery(query, false, payload.confirmToken, images, files);
          return;
        } catch {
          ElMessage.info('已取消发送');
          return;
        }
      }
    }
    reactiveTurn.status = 'error';
    reactiveTurn.error = e instanceof Error ? e.message : '发送失败';
  } finally {
    if (controller === own) controller = undefined;
  }
};

const onSend = async () => {
  const query = draft.value.trim();
  if ((!query && !pendingImages.value.length && !pendingFiles.value.length) || streaming.value) return;
  const imgs = [...pendingImages.value];
  const fls = [...pendingFiles.value];
  draft.value = '';
  pendingImages.value = [];
  pendingFiles.value = [];
  try {
    await sendQuery(query, true, undefined, imgs, fls);
  } catch (e) {
    draft.value = query;
    pendingImages.value = imgs;
    pendingFiles.value = fls;
    ElMessage.error(e instanceof Error ? e.message : '发送失败');
  }
};

const onStop = () => {
  abortStream();
  const active = turns.value.find((t) => t.role === 'assistant' && t.status === 'streaming');
  if (active) active.status = 'stopped';
};

const onRetry = (turn: PrivateTurn) => {
  const index = turns.value.indexOf(turn);
  const previous = index > 0 ? turns.value[index - 1] : undefined;
  if (!previous || previous.role !== 'user') return;
  turns.value.splice(index, 1);
  void sendQuery(previous.content, false);
};

const onNewTopic = () => {
  generation++;
  abortStream();
  turns.value = [];
  topicTitle.value = '';
  privateBotStore.setSession(props.botId, undefined);
};

const openTopicDrawer = async () => {
  topicDrawer.value = true;
  loadingTopics.value = true;
  try {
    sessions.value = await listPrivateSessions(props.botId);
  } catch {
    sessions.value = [];
  } finally {
    loadingTopics.value = false;
  }
};

const onSelectTopic = (s: PrivateSessionVO) => {
  topicTitle.value = s.title;
  privateBotStore.setSession(props.botId, s.id);
  topicDrawer.value = false;
};

const onDeleteTopic = async (s: PrivateSessionVO) => {
  try {
    await deletePrivateSession(props.botId, s.id);
    sessions.value = sessions.value.filter((item) => item.id !== s.id);
    if (sessionId.value === s.id) {
      onNewTopic();
    }
    ElMessage.success('已删除话题');
  } catch {
    // 拦截器提示
  }
};

onBeforeUnmount(() => {
  generation++;
  abortStream();
});
</script>

<style scoped lang="scss">
.private-bot-chat-box {
  position: relative;
  width: 100%;
  height: 100%;
  background: #f8f8f8;
  display: flex;
  flex-direction: column;

  > .el-container {
    height: 100%;
  }

  .el-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0 16px;
    background: #fff;
    border-bottom: 1px solid #ebeef5;

    .title {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 16px;
      font-weight: 600;
      min-width: 0;

      .private-tag {
        flex-shrink: 0;
        padding: 0 6px;
        border-radius: 4px;
        font-size: 11px;
        line-height: 18px;
        color: #b45309;
        background: #fef3c7;
        font-weight: 500;
      }

      .model-tag {
        flex-shrink: 0;
        padding: 0 6px;
        border-radius: 4px;
        font-size: 11px;
        line-height: 18px;
        color: #475569;
        background: #f1f5f9;
        font-weight: 400;
      }

      .topic-title {
        font-size: 13px;
        font-weight: 400;
        color: var(--im-text-color-light);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }
  }

  .isolation-banner {
    padding: 6px 16px;
    font-size: 12px;
    color: #92400e;
    background: #fffbeb;
    border-bottom: 1px solid #fde68a;
    text-align: left;
  }

  .bot-main {
    padding: 0;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  .bot-scroll {
    flex: 1;
    overflow-y: auto;
    padding: 16px 20px;
  }

  .tip {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 40px 20px;
    color: var(--im-text-color-light);

    .description {
      font-size: 13px;
    }
  }

  .bot-turn {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    margin-bottom: 18px;

    &.user {
      justify-content: flex-end;
    }

    .bubble {
      max-width: 72%;
      padding: 10px 14px;
      border-radius: 10px;
      line-height: 1.6;
      font-size: 14px;
      text-align: left;
      word-break: break-word;
    }

    .user-bubble {
      background: var(--im-color-primary);
      color: #fff;
      white-space: pre-wrap;
    }

    .assistant-body {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      align-items: flex-start;

      .assistant-name {
        font-size: 12px;
        color: var(--im-text-color-light);
        margin-bottom: 4px;
      }

      .assistant-bubble {
        display: block;
        width: fit-content;
        min-width: 120px;
        max-width: min(1000px, 100%);
        padding: 12px 16px;
        background: #fff;
        box-shadow: var(--im-box-shadow-lighter);
      }
    }

    .thinking {
      margin-bottom: 8px;
      padding: 6px 10px;
      background: #f8fafc;
      border-radius: 6px;
      font-size: 12px;
      color: #64748b;

      summary {
        cursor: pointer;
        user-select: none;
      }

      .thinking-text {
        margin-top: 6px;
        white-space: pre-wrap;
      }
    }

    .waiting {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: var(--im-text-color-light);
    }

    .turn-status {
      margin-top: 6px;
      font-size: 12px;
      color: var(--im-text-color-light);
      display: flex;
      align-items: center;
      gap: 8px;

      &.error {
        color: var(--im-color-danger);
      }
    }
  }

  .bot-footer {
    background: #fff;
    border-top: 1px solid #ebeef5;
    padding: 10px 16px;

    .composer-box {
      border: 1px solid #dcdfe6;
      border-radius: 14px;
      background: #fff;
      padding: 6px 10px 8px;
      transition: border-color 0.2s ease, box-shadow 0.2s ease;

      &:focus-within {
        border-color: #2563eb;
        box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.12);
      }

      :deep(.el-textarea__inner) {
        border: none;
        box-shadow: none;
        padding: 4px 2px;
        background: transparent;
      }

      .composer-bottom {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-top: 4px;

        .composer-left {
          display: inline-flex;
          align-items: center;
          gap: 8px;
        }

        .composer-tip {
          font-size: 12px;
          color: var(--im-text-color-light);
        }

        .send-icon-btn {
          width: 34px;
          height: 34px;
          border-radius: 50%;
          border: none;
          background: #1d5bbf;
          color: #fff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-size: 18px;
          cursor: pointer;
          transition: background-color 0.18s ease, transform 0.12s ease;

          &:hover:not(:disabled) {
            background: #174999;
            transform: scale(1.04);
          }

          &:disabled {
            background: #cbd5e1;
            cursor: not-allowed;
          }

          &.stop {
            background: #ef4444;

            &:hover {
              background: #dc2626;
            }
          }
        }
      }
    }
  }
}

.drawer-tip {
  text-align: center;
  padding: 24px 0;
  color: var(--im-text-color-light);
  font-size: 13px;
}

.topic-list {
  display: flex;
  flex-direction: column;
  gap: 6px;

  .topic-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 12px;
    border-radius: 8px;
    cursor: pointer;
    border: 1px solid transparent;

    &:hover {
      background: var(--im-background-active);
    }

    &.active {
      background: var(--im-background-active-dark);
      border-color: var(--im-color-primary);
    }

    .topic-name {
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 13px;
      margin-right: 8px;
    }
  }
}
</style>
