<template>
  <div v-if="images.length || files.length" class="attachment-bar">
    <div v-for="img in images" :key="img.id" class="img-chip" :title="img.name">
      <img :src="img.dataUri" :alt="img.name" />
      <button type="button" class="remove-btn" title="移除图片" @click="emit('removeImage', img.id)">×</button>
    </div>
    <div v-for="f in files" :key="f.id" class="file-chip" :title="f.name">
      <el-icon class="file-icon"><Document /></el-icon>
      <span class="file-name">{{ f.name }}</span>
      <span class="file-size">{{ formatFileSize(f.size) }}</span>
      <button type="button" class="file-remove" title="移除文件" @click="emit('removeFile', f.id)">×</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Document } from '@element-plus/icons-vue';
import { formatFileSize, type PendingFile, type PendingImage } from '@/utils/botAttachments';

defineProps<{
  images: PendingImage[];
  files: PendingFile[];
}>();

const emit = defineEmits<{
  (e: 'removeImage', id: string): void;
  (e: 'removeFile', id: string): void;
}>();
</script>

<style scoped lang="scss">
.attachment-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 2px 2px 6px;
}

.img-chip {
  position: relative;
  width: 52px;
  height: 52px;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid #e2e8f0;
  background: #f8fafc;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .remove-btn {
    position: absolute;
    top: 2px;
    right: 2px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    border: none;
    background: rgba(15, 23, 42, 0.72);
    color: #fff;
    font-size: 12px;
    line-height: 16px;
    padding: 0;
    cursor: pointer;

    &:hover {
      background: #ef4444;
    }
  }
}

.file-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 240px;
  padding: 5px 8px;
  border-radius: 8px;
  border: 1px solid #e2e8f0;
  background: #f8fafc;
  font-size: 12px;
  color: #334155;

  .file-icon {
    color: #2563eb;
    flex-shrink: 0;
  }

  .file-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 500;
  }

  .file-size {
    color: #94a3b8;
    font-size: 11px;
    flex-shrink: 0;
  }

  .file-remove {
    border: none;
    background: transparent;
    color: #94a3b8;
    cursor: pointer;
    font-size: 14px;
    line-height: 1;
    padding: 0 2px;

    &:hover {
      color: #ef4444;
    }
  }
}
</style>
