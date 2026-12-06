/** 闲置超时：长时间没有键盘、鼠标、触摸操作时自动退出登录 */

const LAST_ACTIVE_KEY = 'imLastActiveAt';
const ACTIVITY_EVENTS = ['mousedown', 'mousemove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;
const WRITE_INTERVAL_MS = 5_000;
const CHECK_INTERVAL_MS = 15_000;
const DEFAULT_TIMEOUT_MINUTES = 30;

const parseTimeout = (raw: string | undefined): number => {
  const minutes = raw === undefined || raw.trim() === '' ? DEFAULT_TIMEOUT_MINUTES : Number(raw);
  return Number.isFinite(minutes) && minutes > 0 ? minutes * 60_000 : 0;
};

/** 闲置超时时长（毫秒），由 VITE_APP_IDLE_TIMEOUT_MINUTES 配置，0 表示关闭 */
export const IDLE_TIMEOUT_MS = parseTimeout(import.meta.env.VITE_APP_IDLE_TIMEOUT_MINUTES);

let lastWrite = 0;

const readLastActive = (): number | undefined => {
  const value = Number(localStorage.getItem(LAST_ACTIVE_KEY));
  return Number.isFinite(value) && value > 0 ? value : undefined;
};

/** 记录一次用户操作。最近活动时间存在 localStorage，多个标签页共享 */
export const markActive = (force = false): void => {
  const now = Date.now();
  if (!force && now - lastWrite < WRITE_INTERVAL_MS) {
    return;
  }
  lastWrite = now;
  localStorage.setItem(LAST_ACTIVE_KEY, String(now));
};

/** 距最近一次操作是否已超过闲置时长；没有记录时视为未超时 */
export const isIdleExpired = (): boolean => {
  if (!IDLE_TIMEOUT_MS) {
    return false;
  }
  const lastActive = readLastActive();
  return lastActive !== undefined && Date.now() - lastActive >= IDLE_TIMEOUT_MS;
};

const onActivity = () => markActive();

/** 监听某个窗口（含同源 iframe）中的用户操作 */
export const trackActivity = (target: Window | null | undefined): void => {
  if (!target || !IDLE_TIMEOUT_MS) {
    return;
  }
  try {
    ACTIVITY_EVENTS.forEach((name) => target.addEventListener(name, onActivity, { passive: true, capture: true }));
  } catch {
    // 跨域窗口无法监听，忽略
  }
};

export interface IdleWatchOptions {
  /** 返回 true 时视为仍在使用（例如通话中），不会超时 */
  isBusy?: () => boolean;
  onTimeout: () => void;
}

/** 开始闲置检测，返回停止函数 */
export const startIdleWatch = ({ isBusy, onTimeout }: IdleWatchOptions): (() => void) => {
  if (!IDLE_TIMEOUT_MS) {
    return () => undefined;
  }
  if (readLastActive() === undefined) {
    markActive(true);
  }
  const check = () => {
    if (isBusy?.()) {
      markActive();
      return;
    }
    if (isIdleExpired()) {
      stop();
      onTimeout();
    }
  };
  const onVisible = () => {
    if (document.visibilityState === 'visible') {
      check();
    }
  };
  trackActivity(window);
  document.addEventListener('visibilitychange', onVisible);
  const timer = window.setInterval(check, CHECK_INTERVAL_MS);
  const stop = () => {
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisible);
    ACTIVITY_EVENTS.forEach((name) => window.removeEventListener(name, onActivity, { capture: true }));
  };
  check();
  return stop;
};
