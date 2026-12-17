import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import { listCollabRooms, type CollabRoomVO } from '@/api/bot/collab';
import { useBotChatStore } from '@/stores/botChat';
import { useChatStore } from '@/stores/chat';
import { usePrivateBotStore } from '@/stores/privateBot';
import { CONVERSATION_TYPE } from '@/utils/enums';
import type { Conversation } from '@/types';

export const collabConversationKey = (roomId: string) => `collab:${roomId}`;

export const useCollabStore = defineStore('collab', () => {
  const rooms = ref<CollabRoomVO[]>([]);
  const activeRoomId = ref<string>();
  const topMap = ref<Record<string, boolean>>({});
  const lastPreviewMap = ref<Record<string, string>>({});

  watch(
    () => useChatStore().activeConversation,
    (conv) => {
      if (conv) activeRoomId.value = undefined;
    }
  );
  watch(
    () => useBotChatStore().activeTenantId,
    (tid) => {
      if (tid !== undefined) activeRoomId.value = undefined;
    }
  );
  watch(
    () => usePrivateBotStore().activeBotId,
    (bid) => {
      if (bid !== undefined) activeRoomId.value = undefined;
    }
  );

  const findRoom = (roomId: string) => rooms.value.find((r) => r.id === roomId);

  const conversations = computed<Conversation[]>(() => {
    return rooms.value.map((room, idx) => {
      const ts = room.updatedTime ? Date.parse(room.updatedTime) || Date.now() : Date.now();
      const botNames = room.bots.filter((b) => b.available).map((b) => b.name).join('、');
      return {
        key: collabConversationKey(room.id),
        targetId: -(idx + 1),
        type: CONVERSATION_TYPE.COLLAB,
        showName: room.title,
        headImage: undefined,
        isTop: !!topMap.value[room.id],
        isDnd: false,
        lastContent: lastPreviewMap.value[room.id] || (botNames ? `成员：${botNames}` : '多 Bot 协同室'),
        lastSendTime: ts,
        optTime: ts,
        unreadCount: 0,
        lastAtMessageId: -1,
        lastTimeTip: 0,
        maxMessageId: 0,
        minSeqNo: 0,
        maxSeqNo: 0,
        maxReadedId: 0
      };
    });
  });

  const refreshRooms = async () => {
    try {
      rooms.value = await listCollabRooms();
    } catch {
      // 未启用或网络异常时保持现状
    }
  };

  const upsertRoom = (room: CollabRoomVO) => {
    const idx = rooms.value.findIndex((r) => r.id === room.id);
    if (idx >= 0) {
      rooms.value[idx] = room;
    } else {
      rooms.value.unshift(room);
    }
  };

  const removeRoomLocal = (roomId: string) => {
    rooms.value = rooms.value.filter((r) => r.id !== roomId);
    if (activeRoomId.value === roomId) {
      activeRoomId.value = undefined;
    }
  };

  const open = (roomId: string) => {
    activeRoomId.value = roomId;
    useBotChatStore().setActive(undefined);
    usePrivateBotStore().setActive(undefined);
  };

  const setActive = (roomId: string | undefined) => {
    activeRoomId.value = roomId;
    if (roomId !== undefined) {
      useBotChatStore().setActive(undefined);
      usePrivateBotStore().setActive(undefined);
    }
  };

  const touch = (roomId: string, preview: string) => {
    lastPreviewMap.value[roomId] = preview.slice(0, 80);
    const room = findRoom(roomId);
    if (room) {
      room.updatedTime = new Date().toISOString();
    }
  };

  const setTop = (roomId: string, isTop: boolean) => {
    topMap.value[roomId] = isTop;
  };

  const clear = () => {
    rooms.value = [];
    activeRoomId.value = undefined;
    topMap.value = {};
    lastPreviewMap.value = {};
  };

  return {
    rooms,
    activeRoomId,
    conversations,
    findRoom,
    refreshRooms,
    upsertRoom,
    removeRoomLocal,
    open,
    setActive,
    touch,
    setTop,
    clear
  };
});
