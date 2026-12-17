<template>
  <div class="attach-triggers">
    <button type="button" class="icon-trigger" title="上传文件（支持拖拽）" @click="fileInputRef?.click()">
      <el-icon><Paperclip /></el-icon>
    </button>
    <button type="button" class="icon-trigger" title="上传图片（支持 Ctrl+V 粘贴截图）" @click="imageInputRef?.click()">
      <el-icon><Picture /></el-icon>
    </button>
    <input ref="fileInputRef" type="file" multiple class="hidden-input" @change="onPickFiles" />
    <input ref="imageInputRef" type="file" accept="image/*" multiple class="hidden-input" @change="onPickImages" />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { Paperclip, Picture } from '@element-plus/icons-vue';

const emit = defineEmits<{
  (e: 'pick', files: FileList): void;
}>();

const fileInputRef = ref<HTMLInputElement>();
const imageInputRef = ref<HTMLInputElement>();

const onPickFiles = (e: Event) => {
  const input = e.target as HTMLInputElement;
  if (input.files?.length) {
    emit('pick', input.files);
  }
  input.value = '';
};

const onPickImages = (e: Event) => {
  const input = e.target as HTMLInputElement;
  if (input.files?.length) {
    emit('pick', input.files);
  }
  input.value = '';
};
</script>

<style scoped lang="scss">
.attach-triggers {
  display: inline-flex;
  align-items: center;
  gap: 4px;

  .icon-trigger {
    width: 30px;
    height: 30px;
    border-radius: 6px;
    border: none;
    background: transparent;
    color: #64748b;
    font-size: 16px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background-color 0.15s ease, color 0.15s ease;

    &:hover {
      background: #f1f5f9;
      color: #1d5bbf;
    }
  }

  .hidden-input {
    display: none;
  }
}
</style>
