import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import { listPrivateBots, listPrivateSessions, type PrivateBotVO } from '@/api/bot/privateBot';
import { useBotChatStore } from '@/stores/botChat';
import { useChatStore } from '@/stores/chat';
import { useUserStore } from '@/stores/user';
import { CONVERSATION_TYPE } from '@/utils/enums';
import type { Conversation } from '@/types';

export interface PrivateBotConversationState {
  botId: number;
  sessionId?: string;
  lastContent?: string;
  lastSendTime: number;
  isTop?: boolean;
  hidden?: boolean;
}

const STORAGE_PREFIX = 'private-bot-conversations:';

export const privateBotConversationKey = (botId: number) => `pbot:${botId}`;

export const usePrivateBotStore = defineStore('privateBot', () => {
  const bots = ref<PrivateBotVO[]>([]);
  const states = ref<PrivateBotConversationState[]>([]);
  const activeBotId = ref<number>();
  let loadedFor = 0;

  const storageKey = () => STORAGE_PREFIX + useUserStore().userInfo.id;

  // 打开真人会话或企业 Bot 会话时，取消私有模型 Bot 选中状态
  watch(
    () => useChatStore().activeConversation,
    (conv) => {
      if (conv) activeBotId.value = undefined;
    }
  );
  watch(
    () => useBotChatStore().activeTenantId,
    (tenantId) => {
      if (tenantId !== undefined) activeBotId.value = undefined;
    }
  );

  const persist = () => {
    if (!loadedFor) return;
    localStorage.setItem(storageKey(), JSON.stringify(states.value));
  };

  const findBot = (botId: number) => bots.value.find((b) => b.id === botId);
  const findState = (botId: number) => states.value.find((s) => s.botId === botId);

  const conversations = computed<Conversation[]>(() => {
    const list: Conversation[] = [];
    for (const state of states.value) {
      const bot = findBot(state.botId);
      if (!bot || state.hidden) continue;
      list.push({
        key: privateBotConversationKey(state.botId),
        targetId: state.botId,
        type: CONVERSATION_TYPE.PRIVATE_BOT,
        showName: bot.name,
        headImage: bot.avatar || undefined,
        isTop: !!state.isTop,
        isDnd: false,
        lastContent: state.lastContent || `[私有模型] ${bot.modelName}`,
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

  const refreshBots = async () => {
    try {
      bots.value = await listPrivateBots();
    } catch {
      // 未启用或网络异常时保持现状
    }
  };

  const load = async () => {
    const uid = useUserStore().userInfo.id;
    if (!uid) return;
    loadedFor = uid;
    try {
      states.value = JSON.parse(localStorage.getItem(storageKey()) || '[]') as PrivateBotConversationState[];
    } catch {
      states.value = [];
    }
    await refreshBots();
    // 从服务端恢复所有已有历史话题的私有 Bot 会话（解决重新登录 / 跨设备会话列表丢失）
    if (bots.value.length) {
      await Promise.allSettled(
        bots.value.map(async (bot) => {
          const sessions = await listPrivateSessions(bot.id);
          const latest = sessions?.[0];
          if (!latest) return;
          const rawTime = latest.updatedTime || latest.updatedAt || latest.createdTime || latest.createdAt;
          const time = rawTime ? Date.parse(rawTime) || Date.now() : Date.now();
          const state = findState(bot.id);
          if (!state) {
            states.value.push({
              botId: bot.id,
              sessionId: latest.id,
              lastContent: latest.title || `[私有Bot] ${bot.modelName}`,
              lastSendTime: time
            });
          } else {
            if (!state.sessionId) state.sessionId = latest.id;
            if (!state.lastContent && latest.title) state.lastContent = latest.title;
            if (!state.lastSendTime) state.lastSendTime = time;
          }
        })
      );
      persist();
    }
  };

  const upsertBot = (bot: PrivateBotVO) => {
    const idx = bots.value.findIndex((b) => b.id === bot.id);
    if (idx >= 0) {
      bots.value[idx] = bot;
    } else {
      bots.value.unshift(bot);
    }
  };

  const removeBotLocal = (botId: number) => {
    bots.value = bots.value.filter((b) => b.id !== botId);
    states.value = states.value.filter((s) => s.botId !== botId);
    if (activeBotId.value === botId) {
      activeBotId.value = undefined;
    }
    persist();
  };

  const open = (botId: number) => {
    let state = findState(botId);
    if (!state) {
      state = { botId, lastSendTime: Date.now() };
      states.value.push(state);
    }
    state.hidden = false;
    activeBotId.value = botId;
    useBotChatStore().setActive(undefined);
    persist();
  };

  const setActive = (botId: number | undefined) => {
    activeBotId.value = botId;
    if (botId !== undefined) {
      useBotChatStore().setActive(undefined);
    }
  };

  const setSession = (botId: number, sessionId: string | undefined) => {
    const state = findState(botId);
    if (!state) return;
    state.sessionId = sessionId;
    persist();
  };

  const touch = (botId: number, lastContent: string) => {
    const state = findState(botId);
    if (!state) return;
    state.lastContent = lastContent.slice(0, 100);
    state.lastSendTime = Date.now();
    persist();
  };

  const setTop = (botId: number, isTop: boolean) => {
    const state = findState(botId);
    if (!state) return;
    state.isTop = isTop;
    persist();
  };

  const hide = (botId: number) => {
    const state = findState(botId);
    if (!state) return;
    state.hidden = true;
    if (activeBotId.value === botId) activeBotId.value = undefined;
    persist();
  };

  const clear = () => {
    bots.value = [];
    states.value = [];
    activeBotId.value = undefined;
    loadedFor = 0;
  };

  return {
    bots,
    states,
    activeBotId,
    conversations,
    findBot,
    findState,
    refreshBots,
    load,
    upsertBot,
    removeBotLocal,
    open,
    setActive,
    setSession,
    touch,
    setTop,
    hide,
    clear
  };
});
