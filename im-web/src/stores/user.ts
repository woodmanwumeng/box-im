import { defineStore } from 'pinia';
import { ref } from 'vue';
import { getBotMe } from '@/api/admin';
import { getSelf } from '@/api/user';
import type { UserVO } from '@/api/user/types';

export const useUserStore = defineStore('user', () => {
  const userInfo = ref<UserVO>({ id: 0, nickName: '' });
  const isInRtc = ref(false); // 是否正在通话中
  const isPlatformAdmin = ref(false);

  const setUserInfo = (info: UserVO) => {
    userInfo.value = info;
  };

  const setInRtc = (value: boolean) => {
    isInRtc.value = value;
  };

  const clear = () => {
    userInfo.value = { id: 0, nickName: '' };
    isInRtc.value = false;
    isPlatformAdmin.value = false;
  };

  const loadBotAdminState = async () => {
    try {
      const me = await getBotMe();
      isPlatformAdmin.value = Boolean(me?.isPlatformAdmin);
    } catch {
      isPlatformAdmin.value = false;
    }
  };

  const loadUser = async () => {
    const info = await getSelf();
    setUserInfo(info);
    if (info.isBanned) {
      isPlatformAdmin.value = false;
      throw new Error('账户已被封禁');
    }
    await loadBotAdminState();
  };

  return {
    userInfo,
    isInRtc,
    isPlatformAdmin,
    setUserInfo,
    setInRtc,
    clear,
    loadBotAdminState,
    loadUser
  };
});
