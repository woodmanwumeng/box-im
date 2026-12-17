import { createRouter, createWebHashHistory } from 'vue-router';
import * as auth from '@/utils/auth';
import { useUserStore } from '@/stores/user';

const whiteList = ['/login', '/register'];

const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      redirect: '/login'
    },
    {
      path: '/login',
      name: 'Login',
      component: () => import('@/views/LoginView.vue'),
      meta: { title: '登录' }
    },
    {
      path: '/register',
      name: 'Register',
      component: () => import('@/views/RegisterView.vue'),
      meta: { title: '注册' }
    },
    {
      path: '/embed/bot/:tenantId(\\d+)',
      name: 'EmbedBot',
      component: () => import('@/views/EmbedBotView.vue'),
      meta: { title: 'Bot 对话', embed: true }
    },
    {
      path: '/home',
      name: 'Home',
      component: () => import('@/views/HomeView.vue'),
      meta: { requiresAuth: true },
      redirect: '/home/chat',
      children: [
        {
          path: 'chat',
          name: 'Chat',
          component: () => import('@/views/ChatView.vue'),
          meta: { title: '聊天' }
        },
        {
          path: 'friend',
          name: 'Friend',
          component: () => import('@/views/FriendView.vue'),
          meta: { title: '好友', keepAlive: true }
        },
        {
          path: 'group',
          name: 'Group',
          component: () => import('@/views/GroupView.vue'),
          meta: { title: '群聊', keepAlive: true }
        },
        {
          path: 'setting',
          name: 'Setting',
          component: () => import('@/views/SettingView.vue'),
          meta: { title: '设置' }
        },
        {
          path: 'space/:tenantId(\\d+)',
          name: 'SpaceManage',
          component: () => import('@/views/SpaceManageView.vue'),
          meta: { title: '管理空间' }
        },
        {
          path: 'admin',
          name: 'Admin',
          component: () => import('@/views/AdminView.vue'),
          meta: { title: '管理', requiresPlatformAdmin: true },
          redirect: '/home/admin/spaces',
          children: [
            {
              path: 'spaces',
              name: 'AdminSpaces',
              component: () => import('@/views/admin/SpaceAdminView.vue'),
              meta: { title: '机器人(Bot)', requiresPlatformAdmin: true }
            },
            {
              path: 'audit',
              name: 'AdminAudit',
              component: () => import('@/views/admin/AuditAdminView.vue'),
              meta: { title: '审计', requiresPlatformAdmin: true }
            },
            {
              path: 'platform-admins',
              name: 'AdminPlatformAdmins',
              component: () => import('@/views/admin/PlatformAdminView.vue'),
              meta: { title: '平台管理员', requiresPlatformAdmin: true }
            }
          ]
        }
      ]
    }
  ]
});

router.beforeEach(async (to) => {
  if (to.meta.embed) {
    return true;
  }
  if (!whiteList.includes(to.path) && !auth.isLoggedIn()) {
    return '/login';
  }
  if (!to.meta.requiresPlatformAdmin) {
    return true;
  }
  const userStore = useUserStore();
  if (userStore.userInfo.id === 0) {
    try {
      await userStore.loadUser();
    } catch {
      return auth.isLoggedIn() ? '/home/chat' : '/login';
    }
  }
  return userStore.isPlatformAdmin ? true : '/home/chat';
});

export default router;
