<template>
  <el-container class="admin-page">
    <el-aside width="230px" class="admin-aside" :class="{ fullscreen: configStore.fullScreen }">
      <div class="aside-header">
        <span class="aside-title">{{ '管理' }}</span>
      </div>
      <div class="nav-menu">
        <router-link v-for="item in menuItems" :key="item.name" v-slot="{ isActive }" class="nav-link" :to="{ name: item.name }">
          <div class="nav-item" :class="{ active: isActive }">
            <el-icon><component :is="item.icon" /></el-icon>
            <span>{{ item.label }}</span>
          </div>
        </router-link>
      </div>
    </el-aside>
    <el-container class="admin-main">
      <div class="content-header">
        <div class="header-title">{{ route.meta.title }}</div>
      </div>
      <div class="content-body">
        <router-view />
      </div>
    </el-container>
  </el-container>
</template>

<script setup lang="ts">
import type { Component } from 'vue';
import { useRoute } from 'vue-router';
import { Document, OfficeBuilding, UserFilled } from '@element-plus/icons-vue';
import { useConfigStore } from '@/stores/config';

interface MenuItem {
  label: string;
  icon: Component;
  name: string;
}

const route = useRoute();
const configStore = useConfigStore();
const menuItems: MenuItem[] = [
  { label: '机器人(Bot)', icon: OfficeBuilding, name: 'AdminSpaces' },
  { label: '审计', icon: Document, name: 'AdminAudit' },
  { label: '平台管理员', icon: UserFilled, name: 'AdminPlatformAdmins' }
];
</script>

<style lang="scss" scoped>
.admin-page {
  height: 100vh;
  background: #f5f6fa;

  .admin-aside {
    display: flex;
    flex-direction: column;
    height: 100%;
    border-right: 1px solid rgba(0, 0, 0, 0.08);
    box-shadow: 2px 0 8px rgba(0, 0, 0, 0.05);
    background: white;

    &.fullscreen {
      width: 260px !important;
    }

    .aside-header {
      height: 60px;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      padding: 0 20px;
      border-bottom: var(--im-border);

      .aside-title {
        font-size: var(--im-font-size-larger);
        font-weight: 600;
        color: #333;
      }
    }

    .nav-menu {
      flex: 1;
      overflow-y: auto;
      padding: 5px 0;

      .nav-link {
        display: block;
        color: inherit;
        text-decoration: none;
      }

      .nav-item {
        display: flex;
        align-items: center;
        gap: 10px;
        height: 60px;
        margin: 0 3px;
        padding: 5px 12px;
        cursor: pointer;
        border-radius: 10px;
        white-space: nowrap;

        &:hover {
          background-color: var(--im-background-active);
        }

        &.active {
          background-color: var(--im-background-active-dark);
          color: var(--im-color-primary);

          .el-icon {
            color: var(--im-color-primary);
          }
        }

        .el-icon {
          font-size: 18px;
          width: 20px;
          text-align: center;
        }

        span {
          font-size: var(--im-font-size);
        }
      }
    }
  }

  .admin-main {
    display: flex;
    flex-direction: column;
    background: #fcfdff;
    overflow: hidden;

    .content-header {
      height: 60px;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      padding: 0 20px;
      border-bottom: var(--im-border);
      background: white;

      .header-title {
        font-size: var(--im-font-size-larger);
        font-weight: 600;
        color: #333;
      }
    }

    .content-body {
      flex: 1;
      overflow-y: auto;
      background: #fafbfc;
      min-height: 0;
    }
  }
}
</style>
