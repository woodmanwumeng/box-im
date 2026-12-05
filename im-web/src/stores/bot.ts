import { defineStore } from 'pinia';
import { ref } from 'vue';
import { listBots } from '@/api/bot';
import type { BotVO } from '@/api/bot/types';

export const useBotStore = defineStore('bot', () => {
  const bots = ref<BotVO[]>([]);
  const loaded = ref(false);
  let loadSeq = 0;

  const loadBots = async () => {
    const seq = ++loadSeq;
    const list = await listBots();
    if (seq === loadSeq) {
      bots.value = list;
      loaded.value = true;
    }
  };

  const findBot = (tenantId: number) => bots.value.find((bot) => bot.tenantId === tenantId);

  const clear = () => {
    loadSeq++;
    bots.value = [];
    loaded.value = false;
  };

  return { bots, loaded, loadBots, findBot, clear };
});
