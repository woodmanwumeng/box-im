<template>
  <div class="bot-item" :class="{ active }">
    <HeadImage :id="bot.tenantId" :size="42" :name="bot.displayName" :url="bot.avatar || undefined" />
    <div class="bot-info">
      <div class="bot-name">
        <span class="bot-name-text" :title="bot.displayName">{{ bot.displayName }}</span>
        <span class="bot-tag">Bot</span>
      </div>
      <div class="bot-role" :title="bot.roleName">{{ bot.roleName }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { PropType } from 'vue';
import HeadImage from '@/components/common/HeadImage.vue';
import type { BotVO } from '@/api/bot/types';

defineProps({
  bot: {
    type: Object as PropType<BotVO>,
    required: true
  },
  active: {
    type: Boolean,
    default: false
  }
});
</script>

<style scoped lang="scss">
.bot-item {
  height: 60px;
  display: flex;
  align-items: center;
  white-space: nowrap;
  border-radius: 10px;
  margin: 0 3px;
  padding: 5px 8px;
  cursor: pointer;

  &:hover {
    background-color: var(--im-background-active);
  }

  &.active {
    background-color: var(--im-background-active-dark);
  }

  .bot-info {
    flex: 1;
    display: flex;
    flex-direction: column;
    padding-left: 10px;
    overflow: hidden;
    text-align: left;

    .bot-name {
      display: flex;
      align-items: center;
      gap: 6px;

      .bot-name-text {
        font-size: var(--im-font-size);
        overflow: hidden;
        text-overflow: ellipsis;
      }
    }

    .bot-role {
      font-size: var(--im-font-size-smaller);
      color: var(--im-text-color-light);
      overflow: hidden;
      text-overflow: ellipsis;
    }
  }
}

.bot-tag {
  flex-shrink: 0;
  padding: 0 6px;
  border-radius: 4px;
  font-size: 11px;
  line-height: 18px;
  color: var(--im-color-primary);
  background: var(--im-background-active);
}
</style>
