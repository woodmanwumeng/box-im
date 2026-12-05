import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import { listBotConversations } from '@/api/bot/chat';
import { useBotStore } from '@/stores/bot';
import { useChatStore } from '@/stores/chat';
import { useUserStore } from '@/stores/user';
import { CONVERSATION_TYPE } from '@/utils/enums';
import type { Conversation } from '@/types';

/** 一个 Bot 会话：对应用户在该空间内的多个话题，窗口显示当前话题 */
export interface BotConversationState {
  tenantId: number;
  sessionId?: string;
  lastContent?: string;
  lastSendTime: number;
  isTop?: boolean;
  hidden?: boolean;
}

const STORAGE_PREFIX = 'bot-conversations:';

export const botConversationKey = (tenantId: number) => `bot:${tenantId}`;

export const useBotChatStore = defineStore('botChat', () => {
  const states = ref<BotConversationState[]>([]);
  const activeTenantId = ref<number>();
  let loadedFor = 0;

  const storageKey = () => STORAGE_PREFIX + useUserStore().userInfo.id;

  // 打开真人会话时退出 Bot 会话
  watch(
    () => useChatStore().activeConversation,
    (conv) => {
      if (conv) activeTenantId.value = undefined;
    }
  );

  const persist = () => {
    if (!loadedFor) return;
    localStorage.setItem(storageKey(), JSON.stringify(states.value));
  };

  const find = (tenantId: number) => states.value.find((s) => s.tenantId === tenantId);

  /** 只展示仍是成员的 Bot；被移出空间后会话随之消失 */
  const conversations = computed<Conversation[]>(() => {
    const botStore = useBotStore();
    const list: Conversation[] = [];
    for (const state of states.value) {
      const bot = botStore.findBot(state.tenantId);
      if (!bot || state.hidden) continue;
      list.push({
        key: botConversationKey(state.tenantId),
        targetId: state.tenantId,
        type: CONVERSATION_TYPE.BOT,
        showName: bot.displayName,
        headImage: bot.avatar || undefined,
        isTop: !!state.isTop,
        isDnd: false,
        lastContent: state.lastContent || '',
        lastSendTime: state.lastSendTime,
        optTime: state.lastSendTime,
        unreadCount: 0,
        lastAtMessageId: -1,
        lastTimeTip: 0,
        maxMessageId: 0,
        minSeqNo: 0,
        maxSeqNo: 0,
        maxReadedId: 0
      });
    }
    return list;
  });

  const activeState = computed(() => (activeTenantId.value === undefined ? undefined : find(activeTenantId.value)));

  /** 读取本地缓存，再用服务端最近话题补全（跨设备恢复） */
  const load = async () => {
    const uid = useUserStore().userInfo.id;
    if (!uid) return;
    loadedFor = uid;
    try {
      states.value = JSON.parse(localStorage.getItem(storageKey()) || '[]') as BotConversationState[];
    } catch {
      states.value = [];
    }
    try {
      const summaries = await listBotConversations();
      for (const summary of summaries) {
        if (!summary.sessionId) continue;
        const time = summary.updatedAt ? Date.parse(summary.updatedAt) || Date.now() : Date.now();
        const state = find(summary.tenantId);
        if (!state) {
          states.value.push({ tenantId: summary.tenantId, sessionId: summary.sessionId, lastContent: summary.title, lastSendTime: time });
        } else if (!state.sessionId) {
          state.sessionId = summary.sessionId;
        }
      }
      persist();
    } catch {
      // 恢复失败时只使用本地缓存
    }
  };

  /** 打开（必要时新建）某个 Bot 的会话 */
  const open = (tenantId: number) => {
    let state = find(tenantId);
    if (!state) {
      state = { tenantId, lastSendTime: Date.now() };
      states.value.push(state);
    }
    state.hidden = false;
    activeTenantId.value = tenantId;
    persist();
  };

  const setActive = (tenantId: number | undefined) => {
    activeTenantId.value = tenantId;
  };

  const setSession = (tenantId: number, sessionId: string | undefined) => {
    const state = find(tenantId);
    if (!state) return;
    state.sessionId = sessionId;
    persist();
  };

  const touch = (tenantId: number, lastContent: string) => {
    const state = find(tenantId);
    if (!state) return;
    state.lastContent = lastContent.slice(0, 100);
    state.lastSendTime = Date.now();
    persist();
  };

  const setTop = (tenantId: number, isTop: boolean) => {
    const state = find(tenantId);
    if (!state) return;
    state.isTop = isTop;
    persist();
  };

  /** 从会话列表移除；话题仍保存在服务端，可从通讯录重新打开 */
  const hide = (tenantId: number) => {
    const state = find(tenantId);
    if (!state) return;
    state.hidden = true;
    if (activeTenantId.value === tenantId) activeTenantId.value = undefined;
    persist();
  };

  const clear = () => {
    states.value = [];
    activeTenantId.value = undefined;
    loadedFor = 0;
  };

  return { states, activeTenantId, activeState, conversations, load, open, setActive, setSession, touch, setTop, hide, clear };
});
