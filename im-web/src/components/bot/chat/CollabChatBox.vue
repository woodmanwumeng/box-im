<template>
  <div class="collab-chat-box">
    <el-container v-if="room">
      <el-header height="60px">
        <div class="title">
          <span>{{ room.title }}</span>
          <span class="collab-tag">bot群</span>
          <div class="bot-badges">
            <span
              v-for="b in activeBots"
              :key="b.botKey"
              class="mini-badge"
              :class="b.botType === 2 ? 'private' : 'enterprise'"
              :title="b.roleName || b.name">
              {{ b.name }}
            </span>
          </div>
        </div>
        <div class="header-actions">
          <el-button text :icon="Setting" @click="roomDrawer = true">管理成员 Bot</el-button>
        </div>
      </el-header>

      <div class="mode-banner">
        <span>
          直接发送消息将触发<strong>自动总控编排</strong>（调度企业空间 Bot 汇总）；在输入框中输入 <code>@</code> 可指定单个/多个 Bot 接力或并行对比
        </span>
      </div>

      <el-main class="collab-main">
        <div ref="scrollRef" class="collab-scroll" @scroll="onScroll">
          <div v-if="loadingHistory" class="tip">
            <el-icon class="is-loading"><Loading /></el-icon>
            <span>加载协同记录中...</span>
          </div>
          <div v-else-if="!turns.length" class="tip empty">
            <div>欢迎进入「{{ room.title }}」</div>
            <div class="description">
              直接提问将由总控自动协调企业空间 Bot 汇总作答；输入 <code>@</code> 即可选择指定 Bot（或 <code>@全部</code>）交互。
            </div>
          </div>

          <div v-for="turn in turns" :key="turn.turnId" class="turn-group">
            <!-- User message -->
            <div class="msg-row user">
              <div class="bubble user-bubble">
                <div v-if="turn.quotedPreview" class="quoted-chip">引用：{{ turn.quotedPreview }}</div>
                <div v-if="turn.targetNames.length" class="mention-chips">
                  <span v-for="name in turn.targetNames" :key="name" class="mention-tag">@{{ name }}</span>
                </div>
                <div>{{ turn.userContent }}</div>
              </div>
              <HeadImage :id="mine.id" :size="36" :name="mine.nickName" :url="mine.headImageThumb" />
            </div>

            <!-- Auto Meta-Coordinator Turn -->
            <div
              v-if="
                turn.mode === 'auto' &&
                (turn.status === 'streaming' || turn.metaAnswer || turn.metaThinking || turn.subtasks.length || turn.error)
              "
              class="msg-row assistant">
              <div class="meta-avatar">总</div>
              <div class="assistant-body">
                <div class="assistant-name">
                  多 Bot 总控助手
                  <span class="level-tag internal">内网编排</span>
                </div>
                <div class="bubble assistant-bubble">
                  <!-- Subtasks progress panel -->
                  <div v-if="turn.subtasks.length" class="subtasks-panel">
                    <div class="subtasks-header">
                      协同调度 {{ turn.subtasks.length }} 个 Bot
                    </div>
                    <details v-for="sub in turn.subtasks" :key="sub.taskId" class="subtask-card">
                      <summary>
                        <el-icon v-if="sub.status === 'streaming'" class="is-loading"><Loading /></el-icon>
                        <el-icon v-else-if="sub.status === 'error'" class="icon-err"><CircleClose /></el-icon>
                        <el-icon v-else class="icon-ok"><CircleCheck /></el-icon>
                        <span class="sub-bot-name">{{ sub.botName }}</span>
                        <span v-if="sub.taskQuery" class="sub-task-q">{{ sub.taskQuery }}</span>
                      </summary>
                      <div v-if="sub.thinking" class="thinking-text">{{ sub.thinking }}</div>
                      <div v-if="sub.answer" class="markdown-body sub-answer" v-html="renderMd(sub.answer, sub.status === 'streaming')" />
                      <div v-else-if="sub.error" class="err-text">{{ sub.error }}</div>
                    </details>
                  </div>

                  <details v-if="turn.metaThinking" class="thinking">
                    <summary>总控思考过程</summary>
                    <div class="thinking-text">{{ turn.metaThinking }}</div>
                  </details>

                  <div v-if="turn.metaAnswer" class="markdown-body" v-html="renderMd(turn.metaAnswer, turn.status === 'streaming')" />
                  <div v-else-if="turn.status === 'streaming'" class="waiting">
                    <el-icon class="is-loading"><Loading /></el-icon>
                    <span>正在协调多个 Bot 分析汇总…</span>
                  </div>

                  <div v-if="turn.references.length" class="references">
                    <div class="ref-title">跨空间引用来源</div>
                    <div v-for="(r, idx) in turn.references" :key="idx" class="ref-item" :title="r.content">
                      <span v-if="r.bot_name" class="ref-bot">[{{ r.bot_name }}]</span> {{ r.title }}
                    </div>
                  </div>
                  <div v-if="turn.error" class="err-text">{{ turn.error }}</div>
                </div>
              </div>
            </div>

            <!-- Mention Mode: standard vertical chat messages -->
            <template v-else>
              <div v-for="reply in turn.botReplies" :key="reply.taskId" class="msg-row assistant">
                <div class="bot-avatar" :class="reply.securityLevel === 'EXTERNAL' ? 'external' : 'internal'">
                  {{ (reply.botName || 'B').slice(0, 1) }}
                </div>
                <div class="assistant-body">
                  <div class="assistant-name">
                    <span>{{ reply.botName }}</span>
                    <span class="level-tag" :class="reply.securityLevel === 'EXTERNAL' ? 'external' : 'internal'">
                      {{ reply.securityLevel === 'EXTERNAL' ? '私有外网' : '企业空间' }}
                    </span>
                    <el-button
                      v-if="reply.messageId && reply.status === 'done'"
                      link
                      type="primary"
                      size="small"
                      class="quote-inline-btn"
                      @click="onQuoteReply(reply)">
                      引用并 @ 其他 Bot
                    </el-button>
                  </div>
                  <div class="bubble assistant-bubble">
                    <details v-if="reply.thinking" class="thinking">
                      <summary>思考过程</summary>
                      <div class="thinking-text">{{ reply.thinking }}</div>
                    </details>
                    <div v-if="reply.answer" class="markdown-body" v-html="renderMd(reply.answer, reply.status === 'streaming')" />
                    <div v-else-if="reply.status === 'streaming'" class="waiting">
                      <el-icon class="is-loading"><Loading /></el-icon>
                      <span>思考中…</span>
                    </div>
                    <div v-if="reply.error" class="err-text">{{ reply.error }}</div>
                    <div v-if="reply.references.length" class="references">
                      <div class="ref-title">引用来源</div>
                      <div v-for="(r, idx) in reply.references" :key="idx" class="ref-item" :title="r.content">
                        {{ r.title }}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div v-if="turn.error && !turn.botReplies.some((r) => r.error)" class="turn-err-banner">
                {{ turn.error }}
              </div>
            </template>
          </div>
        </div>
      </el-main>

      <el-footer height="auto" class="collab-footer">
        <!-- Quoted context bar -->
        <div v-if="quotedReply" class="quoted-bar">
          <span class="quoted-label">
            引用「{{ quotedReply.botName }}」的回答（{{ quotedReply.securityLevel === 'EXTERNAL' ? '外网' : '企业内网' }}）：
            {{ quotedReply.answer.slice(0, 60) }}...
          </span>
          <el-button link type="danger" size="small" @click="quotedReply = undefined">取消引用</el-button>
        </div>

        <!-- Inline @ mention popup -->
        <div class="input-wrapper">
          <div v-if="mentionOpen && mentionCandidates.length" class="mention-popup">
            <div
              v-for="(item, idx) in mentionCandidates"
              :key="item.key"
              class="mention-option"
              :class="{ active: idx === mentionActiveIdx }"
              @mousedown.prevent="selectMentionCandidate(item)">
              <span class="opt-name">@{{ item.name }}</span>
              <span class="opt-tag" :class="item.tagClass">{{ item.tagLabel }}</span>
              <span v-if="item.desc" class="opt-desc">{{ item.desc }}</span>
            </div>
          </div>

          <div class="composer-box" @dragover.prevent @drop.prevent="onDropFiles">
            <BotAttachmentBar
              :images="pendingImages"
              :files="pendingFiles"
              @remove-image="(id) => (pendingImages = pendingImages.filter((i) => i.id !== id))"
              @remove-file="(id) => (pendingFiles = pendingFiles.filter((f) => f.id !== id))" />
            <el-input
              ref="inputRef"
              v-model="draft"
              type="textarea"
              :rows="3"
              resize="none"
              maxlength="8000"
              placeholder="输入问题自动总控协同；输入 @ 选择指定 Bot；支持粘贴图片或拖拽文件（Shift + Enter 发送）"
              @paste="onPaste"
              @input="updateMentionPopup"
              @click="updateMentionPopup"
              @blur="onInputBlur"
              @keydown="onInputKeydown" />
            <div class="composer-bottom">
              <div class="composer-left">
                <BotAttachTriggers @pick="onPickFiles" />
                <span class="mode-hint">
                  {{
                    parsedMentions.targets.length === 0
                      ? '自动总控模式（未 @ 指定 Bot，自动调度企业空间 Bot）'
                      : `指定交互：${parsedMentions.names.map((n) => '@' + n).join(' ')}`
                  }}
                </span>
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
        </div>
      </el-footer>
    </el-container>

    <CollabRoomDrawer v-model="roomDrawer" :room="room" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { ElMessage, ElMessageBox } from 'element-plus';
import { CircleCheck, CircleClose, Loading, Right, Setting, VideoPause } from '@element-plus/icons-vue';
import HeadImage from '@/components/common/HeadImage.vue';
import CollabRoomDrawer from '@/components/bot/CollabRoomDrawer.vue';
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
  listCollabMessages,
  stopCollabTurn,
  streamCollabChat,
  type CollabMessageVO,
  type CollabStreamEvent
} from '@/api/bot/collab';
import { useCollabStore } from '@/stores/collab';
import { useUserStore } from '@/stores/user';
import { renderAnswerMarkdown } from '@/utils/markdown';

interface RefItem {
  bot_name?: string;
  title: string;
  content?: string;
}

interface SubBotCard {
  taskId: string;
  botKey: string;
  botName: string;
  botType: number;
  securityLevel: 'INTERNAL' | 'EXTERNAL';
  taskQuery?: string;
  thinking: string;
  answer: string;
  status: 'streaming' | 'done' | 'error' | 'stopped';
  messageId?: number;
  error?: string;
  references: RefItem[];
}

interface CollabTurn {
  turnId: string;
  mode: 'auto' | 'mention';
  userContent: string;
  targetNames: string[];
  quotedPreview?: string;
  subtasks: SubBotCard[];
  botReplies: SubBotCard[];
  metaThinking: string;
  metaAnswer: string;
  references: RefItem[];
  status: 'streaming' | 'done' | 'error' | 'stopped';
  error?: string;
}

const props = defineProps<{
  roomId: string;
}>();

const collabStore = useCollabStore();
const { userInfo: mine } = storeToRefs(useUserStore());

const room = computed(() => collabStore.findRoom(props.roomId));
const activeBots = computed(() => (room.value?.bots || []).filter((b) => b.available));

const turns = ref<CollabTurn[]>([]);
const draft = ref('');
const pendingImages = ref<PendingImage[]>([]);
const pendingFiles = ref<PendingFile[]>([]);
const quotedReply = ref<SubBotCard>();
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
const loadingHistory = ref(false);
const roomDrawer = ref(false);
const scrollRef = ref<HTMLElement>();
const inputRef = ref<{ textarea?: HTMLTextAreaElement }>();
const stickToBottom = ref(true);

// @ mention autocomplete state
const mentionOpen = ref(false);
const mentionQuery = ref('');
const mentionStartPos = ref(-1);
const mentionActiveIdx = ref(0);

interface MentionCandidate {
  key: string;
  name: string;
  tagLabel: string;
  tagClass: string;
  desc?: string;
}

let controller: AbortController | undefined;
let activeTurnId: string | undefined;

const streaming = computed(() => turns.value.some((t) => t.status === 'streaming'));

const mentionCandidates = computed<MentionCandidate[]>(() => {
  const kw = mentionQuery.value.trim().toLowerCase();
  const list: MentionCandidate[] = [];
  if (activeBots.value.length > 1 && (!kw || '全部'.includes(kw) || 'all'.includes(kw))) {
    list.push({
      key: '__all__',
      name: '全部',
      tagLabel: '并行对比',
      tagClass: 'all',
      desc: `同时调用全部 ${activeBots.value.length} 个 Bot`
    });
  }
  for (const b of activeBots.value) {
    if (!kw || b.name.toLowerCase().includes(kw) || (b.roleName || '').toLowerCase().includes(kw)) {
      list.push({
        key: b.botKey,
        name: b.name,
        tagLabel: b.botType === 2 ? '私有外网' : '企业空间',
        tagClass: b.botType === 2 ? 'external' : 'internal',
        desc: b.roleName
      });
    }
  }
  return list;
});

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Parse @Bot mentions from draft text; if none matched -> auto mode */
const parsedMentions = computed(() => {
  const text = draft.value;
  if (!text.includes('@')) {
    return { targets: [] as { botType: 1 | 2; targetId: number }[], names: [] as string[], stripped: text.trim() };
  }
  // Check @全部 first
  if (activeBots.value.length > 1 && /(^|\s)@全部(?=\s|$)/.test(text)) {
    const stripped = text.replace(/(^|\s)@全部(?=\s|$)/g, ' ').trim();
    return {
      targets: activeBots.value.map((b) => ({ botType: b.botType, targetId: b.targetId })),
      names: activeBots.value.map((b) => b.name),
      stripped: stripped || text.trim()
    };
  }
  // Match longer bot names first so prefixes don't shadow full names
  const sorted = [...activeBots.value].sort((a, b) => b.name.length - a.name.length);
  const matchedKeys = new Set<string>();
  const targets: { botType: 1 | 2; targetId: number }[] = [];
  const names: string[] = [];
  let stripped = text;
  for (const b of sorted) {
    const re = new RegExp(`(^|\\s)@${escapeRegExp(b.name)}(?=\\s|$)`, 'g');
    if (re.test(stripped)) {
      if (!matchedKeys.has(b.botKey)) {
        matchedKeys.add(b.botKey);
        targets.push({ botType: b.botType, targetId: b.targetId });
        names.push(b.name);
      }
      stripped = stripped.replace(re, ' ');
    }
  }
  return { targets, names, stripped: stripped.trim() || text.trim() };
});

const getTextarea = () => inputRef.value?.textarea;

const updateMentionPopup = () => {
  const el = getTextarea();
  if (!el) return;
  const pos = el.selectionStart ?? draft.value.length;
  const before = draft.value.slice(0, pos);
  const match = before.match(/(^|\s)@([^\s@]*)$/);
  if (match) {
    mentionStartPos.value = pos - match[2].length - 1;
    mentionQuery.value = match[2];
    mentionActiveIdx.value = 0;
    mentionOpen.value = true;
  } else {
    mentionOpen.value = false;
  }
};

const selectMentionCandidate = (item: MentionCandidate) => {
  const el = getTextarea();
  const pos = el?.selectionStart ?? draft.value.length;
  const start = mentionStartPos.value >= 0 ? mentionStartPos.value : pos;
  const insertion = `@${item.name} `;
  draft.value = draft.value.slice(0, start) + insertion + draft.value.slice(pos);
  mentionOpen.value = false;
  void nextTick(() => {
    const ta = getTextarea();
    if (ta) {
      const nextPos = start + insertion.length;
      ta.focus();
      ta.setSelectionRange(nextPos, nextPos);
    }
  });
};

const onInputBlur = () => {
  setTimeout(() => {
    mentionOpen.value = false;
  }, 150);
};

const onInputKeydown = (e: KeyboardEvent) => {
  if (mentionOpen.value && mentionCandidates.value.length) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      mentionActiveIdx.value = (mentionActiveIdx.value + 1) % mentionCandidates.value.length;
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      mentionActiveIdx.value =
        (mentionActiveIdx.value - 1 + mentionCandidates.value.length) % mentionCandidates.value.length;
      return;
    }
    if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      selectMentionCandidate(mentionCandidates.value[mentionActiveIdx.value]);
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      mentionOpen.value = false;
      return;
    }
  }
  if (e.key === 'Enter' && e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
    e.preventDefault();
    void onSend();
  }
};

const renderMd = (text: string, isStreaming: boolean) => renderAnswerMarkdown(text, isStreaming ? ' ▍' : '');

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

const onQuoteReply = (reply: SubBotCard) => {
  quotedReply.value = reply;
  const suffix = draft.value && !/\s$/.test(draft.value) ? ' @' : '@';
  draft.value += suffix;
  void nextTick(() => {
    const ta = getTextarea();
    if (ta) {
      ta.focus();
      ta.setSelectionRange(draft.value.length, draft.value.length);
      updateMentionPopup();
    }
  });
};

const parseJsonSafe = <T,>(raw: string | undefined, fallback: T): T => {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

const buildTurnsFromHistory = (messages: CollabMessageVO[]): CollabTurn[] => {
  const map = new Map<string, CollabTurn>();
  const order: CollabTurn[] = [];
  for (const m of messages) {
    let turn = map.get(m.turnId);
    if (!turn) {
      turn = {
        turnId: m.turnId,
        mode: 'auto',
        userContent: '',
        targetNames: [],
        subtasks: [],
        botReplies: [],
        metaThinking: '',
        metaAnswer: '',
        references: [],
        status: 'done'
      };
      map.set(m.turnId, turn);
      order.push(turn);
    }
    if (m.role === 'user') {
      turn.userContent = m.content;
      if (m.sourceBotName) {
        turn.mode = 'mention';
        turn.targetNames = m.sourceBotName
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      }
    } else if (m.role === 'meta') {
      turn.mode = 'auto';
      turn.metaAnswer = m.content || '';
      turn.metaThinking = m.thinking || '';
      turn.references = parseJsonSafe<RefItem[]>(m.referencesJson, []);
      const subs = parseJsonSafe<
        { taskId: string; botKey: string; botName: string; botType: number; securityLevel: 'INTERNAL' | 'EXTERNAL'; taskQuery?: string; status: string; answer?: string; error?: string; references?: RefItem[] }[]
      >(m.subtasksJson, []);
      turn.subtasks = subs.map((s) => ({
        taskId: s.taskId,
        botKey: s.botKey,
        botName: s.botName,
        botType: s.botType,
        securityLevel: s.securityLevel || 'INTERNAL',
        taskQuery: s.taskQuery,
        thinking: '',
        answer: s.answer || '',
        status: (s.status as SubBotCard['status']) || 'done',
        error: s.error,
        references: s.references || []
      }));
    } else if (m.role === 'bot') {
      turn.mode = 'mention';
      const botName = m.sourceBotName || 'Bot';
      if (!turn.targetNames.includes(botName)) {
        turn.targetNames.push(botName);
      }
      turn.botReplies.push({
        taskId: `msg-${m.id}`,
        botKey: `${m.sourceBotType === 2 ? 'pri' : 'ent'}:${m.sourceBotId}`,
        botName: m.sourceBotName || 'Bot',
        botType: m.sourceBotType || 1,
        securityLevel: m.securityLevel || 'INTERNAL',
        thinking: m.thinking || '',
        answer: m.content || '',
        status: (m.status as SubBotCard['status']) || 'done',
        messageId: m.id,
        references: parseJsonSafe<RefItem[]>(m.referencesJson, [])
      });
    }
  }
  return order;
};

const loadHistory = async () => {
  loadingHistory.value = true;
  try {
    const msgs = await listCollabMessages(props.roomId);
    turns.value = buildTurnsFromHistory(msgs);
    scrollToBottom(true);
  } catch {
    turns.value = [];
  } finally {
    loadingHistory.value = false;
  }
};

watch(
  () => props.roomId,
  () => {
    controller?.abort();
    mentionOpen.value = false;
    quotedReply.value = undefined;
    void loadHistory();
  },
  { immediate: true }
);

const sendRequest = async (
  query: string,
  mode: 'auto' | 'mention',
  targets: { botType: 1 | 2; targetId: number }[],
  quotedIds: number[],
  quotedPreview: string | undefined,
  confirmToken?: string,
  images: PendingImage[] = [],
  files: PendingFile[] = []
) => {
  const localTurnId = `local-${Date.now()}`;
  const targetNames =
    mode === 'mention'
      ? activeBots.value.filter((b) => targets.some((t) => t.botType === b.botType && t.targetId === b.targetId)).map((b) => b.name)
      : [];
  const displayUser = formatAttachmentSummary(images, files, query);

  const turn: CollabTurn = {
    turnId: localTurnId,
    mode,
    userContent: displayUser,
    targetNames,
    quotedPreview,
    subtasks: [],
    botReplies: [],
    metaThinking: '',
    metaAnswer: '',
    references: [],
    status: 'streaming'
  };
  turns.value.push(turn);
  const reactiveTurn = turns.value[turns.value.length - 1];
  stickToBottom.value = true;
  scrollToBottom(true);
  collabStore.touch(props.roomId, displayUser);

  controller?.abort();
  const own = new AbortController();
  controller = own;

  const findCard = (taskId: string) => {
    const arr = reactiveTurn.mode === 'auto' ? reactiveTurn.subtasks : reactiveTurn.botReplies;
    return arr.find((c) => c.taskId === taskId);
  };

  try {
    const att = toAttachmentPayloads(images, files);
    await streamCollabChat(
      props.roomId,
      {
        query,
        mode,
        targets: mode === 'mention' ? targets : undefined,
        quotedMessageIds: quotedIds.length ? quotedIds : undefined,
        ...att,
        confirm_token: confirmToken
      },
      {
        signal: own.signal,
        onEvent: (ev: CollabStreamEvent) => {
          if (ev.turn_id) {
            activeTurnId = ev.turn_id;
          }
          if (ev.response_type === 'plan' && ev.tasks) {
            reactiveTurn.subtasks = ev.tasks.map((t) => ({
              taskId: t.task_id,
              botKey: t.bot_key,
              botName: t.bot_name,
              botType: t.bot_key.startsWith('pri:') ? 2 : 1,
              securityLevel: t.bot_key.startsWith('pri:') ? 'EXTERNAL' : 'INTERNAL',
              taskQuery: t.task_query,
              thinking: '',
              answer: '',
              status: 'streaming',
              references: []
            }));
          } else if (ev.response_type === 'subtask_start' && ev.task_id) {
            const existing = findCard(ev.task_id);
            if (!existing) {
              const card: SubBotCard = {
                taskId: ev.task_id,
                botKey: ev.bot_key || '',
                botName: ev.bot_name || 'Bot',
                botType: ev.bot_type || 1,
                securityLevel: ev.security_level || 'INTERNAL',
                thinking: '',
                answer: '',
                status: 'streaming',
                references: []
              };
              if (reactiveTurn.mode === 'auto') {
                reactiveTurn.subtasks.push(card);
              } else {
                reactiveTurn.botReplies.push(card);
              }
            }
          } else if (ev.response_type === 'subtask_chunk' && ev.task_id && ev.content) {
            const card = findCard(ev.task_id);
            if (card) {
              if (ev.channel === 'thinking') card.thinking += ev.content;
              else card.answer += ev.content;
            }
          } else if (ev.response_type === 'subtask_done' && ev.task_id) {
            const card = findCard(ev.task_id);
            if (card) {
              card.status = (ev.status as SubBotCard['status']) || 'done';
              if (ev.message_id) card.messageId = ev.message_id;
              if (ev.error) card.error = ev.error;
              if (ev.references?.length) card.references = ev.references;
            }
          } else if (ev.response_type === 'thinking' && ev.content) {
            reactiveTurn.metaThinking += ev.content;
          } else if (ev.response_type === 'answer' && ev.content) {
            reactiveTurn.metaAnswer += ev.content;
          } else if (ev.response_type === 'references' && ev.references) {
            reactiveTurn.references = ev.references;
          } else if (ev.response_type === 'complete' || ev.done) {
            reactiveTurn.status = 'done';
          } else if (ev.response_type === 'error') {
            reactiveTurn.status = 'error';
            reactiveTurn.error = ev.message || '协同执行失败';
          }
          scrollToBottom();
        }
      }
    );
    if (reactiveTurn.status === 'streaming') {
      reactiveTurn.status = 'done';
    }
  } catch (e) {
    if (own.signal.aborted) {
      reactiveTurn.status = 'stopped';
      return;
    }
    if (e instanceof BotStreamError && e.code === 428) {
      const idx = turns.value.indexOf(reactiveTurn);
      if (idx >= 0) turns.value.splice(idx, 1);
      const payload = (e.data || {}) as RiskConfirmPayload & { egressCrossLevel?: boolean };
      if (payload.confirmToken) {
        const title = payload.egressCrossLevel ? '企业数据外发安全提示' : '内容安全风险提示';
        const detail = `${payload.reason || e.message}\n\n确认后将记录审计日志并继续发送，是否继续？`;
        try {
          await ElMessageBox.confirm(detail, title, {
            confirmButtonText: '确认继续发送',
            cancelButtonText: '取消',
            type: 'warning'
          });
          await sendRequest(query, mode, targets, quotedIds, quotedPreview, payload.confirmToken, images, files);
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
    if (controller === own) {
      controller = undefined;
      activeTurnId = undefined;
    }
  }
};

const onSend = async () => {
  const raw = draft.value.trim();
  if ((!raw && !pendingImages.value.length && !pendingFiles.value.length) || streaming.value) return;
  const parsed = parsedMentions.value;
  const mode: 'auto' | 'mention' = parsed.targets.length > 0 ? 'mention' : 'auto';
  const query = mode === 'mention' ? parsed.stripped : raw;
  const targets = parsed.targets;
  const quotedIds = quotedReply.value?.messageId ? [quotedReply.value.messageId] : [];
  const quotedPreview = quotedReply.value
    ? `${quotedReply.value.botName}：${quotedReply.value.answer.slice(0, 40)}...`
    : undefined;
  const imgs = [...pendingImages.value];
  const fls = [...pendingFiles.value];
  draft.value = '';
  pendingImages.value = [];
  pendingFiles.value = [];
  mentionOpen.value = false;
  quotedReply.value = undefined;
  await sendRequest(query, mode, targets, quotedIds, quotedPreview, undefined, imgs, fls);
};

const onStop = () => {
  if (activeTurnId) {
    void stopCollabTurn(props.roomId, activeTurnId).catch(() => undefined);
  }
  controller?.abort();
};

onBeforeUnmount(() => {
  controller?.abort();
});
</script>

<style scoped lang="scss">
.collab-chat-box {
  width: 100%;
  height: 100%;
  background: #f8f9fb;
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
      overflow: hidden;

      .collab-tag {
        flex-shrink: 0;
        padding: 0 6px;
        border-radius: 4px;
        font-size: 11px;
        line-height: 18px;
        color: #f8fafc;
        background: #1e293b;
        font-weight: 500;
      }

      .bot-badges {
        display: flex;
        align-items: center;
        gap: 4px;
        overflow: hidden;

        .mini-badge {
          padding: 0 6px;
          border-radius: 4px;
          font-size: 11px;
          line-height: 18px;
          font-weight: 400;
          white-space: nowrap;

          &.enterprise {
            color: var(--im-color-primary);
            background: var(--im-background-active);
          }

          &.private {
            color: #b45309;
            background: #fef3c7;
          }
        }
      }
    }
  }

  .mode-banner {
    padding: 6px 16px;
    font-size: 12px;
    color: #065f46;
    background: #ecfdf5;
    border-bottom: 1px solid #a7f3d0;
    text-align: left;
  }

  .collab-main {
    padding: 0;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  .collab-scroll {
    flex: 1;
    overflow-y: auto;
    padding: 16px 20px;
  }

  .tip {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 40px 20px;
    color: var(--im-text-color-light);

    .description {
      font-size: 13px;
    }
  }

  .turn-group {
    margin-bottom: 22px;
  }

  .msg-row {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    margin-bottom: 12px;

    &.user {
      justify-content: flex-end;
    }
  }

  .meta-avatar,
  .bot-avatar {
    width: 36px;
    height: 36px;
    border-radius: 8px;
    color: #fff;
    font-weight: 600;
    font-size: 15px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .meta-avatar {
    background: linear-gradient(135deg, #1e293b, #0f172a);
  }

  .bot-avatar.internal {
    background: linear-gradient(135deg, #2563eb, #1d4ed8);
  }

  .bot-avatar.external {
    background: linear-gradient(135deg, #d97706, #b45309);
  }

  .quote-inline-btn {
    margin-left: 4px;
    font-size: 12px;
  }

  .bubble {
    max-width: 78%;
    padding: 10px 14px;
    border-radius: 10px;
    font-size: 14px;
    line-height: 1.6;
    text-align: left;
    word-break: break-word;
  }

  .user-bubble {
    background: var(--im-color-primary);
    color: #fff;
    white-space: pre-wrap;

    .quoted-chip {
      font-size: 12px;
      padding: 4px 8px;
      margin-bottom: 6px;
      border-radius: 6px;
      background: rgba(255, 255, 255, 0.18);
    }

    .mention-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-bottom: 4px;

      .mention-tag {
        font-size: 12px;
        padding: 1px 6px;
        border-radius: 4px;
        background: rgba(255, 255, 255, 0.25);
      }
    }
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
      display: flex;
      align-items: center;
      gap: 6px;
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

  .level-tag {
    padding: 0 6px;
    border-radius: 4px;
    font-size: 11px;
    line-height: 18px;

    &.internal {
      color: #0369a1;
      background: #e0f2fe;
    }

    &.external {
      color: #b45309;
      background: #fef3c7;
    }
  }

  .subtasks-panel {
    margin-bottom: 10px;
    padding: 8px 10px;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 8px;

    .subtasks-header {
      font-size: 12px;
      font-weight: 600;
      color: #475569;
      margin-bottom: 6px;
    }

    .subtask-card {
      margin-bottom: 6px;
      padding: 6px 8px;
      background: #fff;
      border: 1px solid #e2e8f0;
      border-radius: 6px;

      summary {
        display: flex;
        align-items: center;
        gap: 6px;
        cursor: pointer;
        font-size: 13px;

        .icon-ok {
          color: #10b981;
        }

        .icon-err {
          color: #ef4444;
        }

        .sub-bot-name {
          font-weight: 600;
        }

        .sub-task-q {
          color: var(--im-text-color-light);
          font-size: 12px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
      }

      .sub-answer {
        margin-top: 8px;
        font-size: 13px;
        border-top: 1px dashed #e2e8f0;
        padding-top: 6px;
      }
    }
  }

  .parallel-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 12px;
    padding-left: 10px;

    &.multi {
      grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
    }

    .bot-card {
      background: #fff;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px 14px;
      text-align: left;

      .bot-card-header {
        display: flex;
        align-items: center;
        gap: 8px;
        padding-bottom: 8px;
        margin-bottom: 8px;
        border-bottom: 1px solid #f1f5f9;

        .bot-card-name {
          font-weight: 600;
          font-size: 14px;
        }

        .spacer {
          flex: 1;
        }
      }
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
    font-size: 13px;
  }

  .err-text {
    margin-top: 6px;
    font-size: 12px;
    color: var(--im-color-danger);
  }

  .turn-err-banner {
    margin: 6px 0 0 46px;
    font-size: 12px;
    color: var(--im-color-danger);
    text-align: left;
  }

  .references {
    margin-top: 10px;
    padding-top: 8px;
    border-top: 1px dashed #e2e8f0;
    font-size: 12px;
    color: #64748b;

    .ref-title {
      font-weight: 600;
      margin-bottom: 4px;
    }

    .ref-item {
      line-height: 1.5;

      .ref-bot {
        color: #0369a1;
        font-weight: 500;
      }
    }
  }

  .collab-footer {
    background: #fff;
    border-top: 1px solid #ebeef5;
    padding: 10px 16px;
    display: flex;
    flex-direction: column;
    gap: 8px;

    .quoted-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 6px 10px;
      border-radius: 6px;
      background: #f1f5f9;
      font-size: 12px;
      color: #475569;
    }

    .input-wrapper {
      position: relative;

      .mention-popup {
        position: absolute;
        left: 0;
        bottom: calc(100% + 6px);
        min-width: 260px;
        max-width: 420px;
        max-height: 220px;
        overflow-y: auto;
        background: #fff;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        box-shadow: 0 8px 24px rgba(15, 23, 42, 0.12);
        padding: 4px;
        z-index: 30;

        .mention-option {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 7px 10px;
          border-radius: 6px;
          cursor: pointer;
          font-size: 13px;
          text-align: left;

          &:hover,
          &.active {
            background: var(--im-background-active);
          }

          .opt-name {
            font-weight: 600;
            color: var(--im-text-color);
            flex-shrink: 0;
          }

          .opt-tag {
            padding: 0 6px;
            border-radius: 4px;
            font-size: 11px;
            line-height: 18px;
            flex-shrink: 0;

            &.internal {
              color: #0369a1;
              background: #e0f2fe;
            }

            &.external {
              color: #b45309;
              background: #fef3c7;
            }

            &.all {
              color: #047857;
              background: #d1fae5;
            }
          }

          .opt-desc {
            font-size: 12px;
            color: var(--im-text-color-light);
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
        }
      }
    }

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
          min-width: 0;
        }

        .mode-hint {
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
          transition: background-color 0.18s ease, transform 0.12s ease, opacity 0.18s ease;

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
</style>
