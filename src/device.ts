/** Phone extras: screen wake lock, the slow-phone check, the iPhone install tip, offline support. */

/** Keep the screen on while `set(true)`, where the browser can. */
export function createWakeLock() {
  let wanted = false;
  let lock: WakeLockSentinel | null = null;
  return {
    set(on: boolean) {
      if (on === wanted) return;
      wanted = on;
      if (!on) {
        lock?.release().catch(() => {});
        lock = null;
        return;
      }
      navigator.wakeLock?.request('screen').then((l) => {
        if (wanted && !lock) lock = l;
        else l.release().catch(() => {});
      }).catch(() => {}); // low battery, or not allowed: play on
    },
  };
}

/** Says `true`, once, after `seconds` in a row below `minFps`. */
export function createFpsWatch(minFps = 45, seconds = 5) {
  let time = 0, frames = 0, slow = 0, done = false;
  return (elapsed: number, playing: boolean) => {
    if (done || !playing) {
      time = frames = slow = 0;
      return false;
    }
    time += elapsed;
    frames++;
    if (time < 1) return false;
    slow = frames / time < minFps ? slow + time : 0;
    time = frames = 0;
    done = slow >= seconds;
    return done;
  };
}

/** Safari on an iPhone, not yet added to the Home Screen. */
export function canAddToIphoneHomeScreen() {
  const ua = navigator.userAgent;
  const safari = /iPhone/.test(ua) && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA/.test(ua);
  const installed = (navigator as { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;
  return safari && !installed;
}

/**
 * Offline support, in the built game only. A new version downloads in the background, then takes
 * over and reloads the page as soon as `safe()` says so, so it never changes under a run.
 */
export function registerServiceWorker(safe: () => boolean) {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  const hadOne = !!sw.controller; // the very first install needs no reload
  let reloading = false;
  sw.addEventListener('controllerchange', () => {
    if (!hadOne || reloading) return;
    reloading = true;
    location.reload();
  });
  sw.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
    const check = () => { if (!document.hidden) reg.update().catch(() => {}); };
    check();
    document.addEventListener('visibilitychange', check);
    setInterval(() => { if (reg.waiting && safe()) reg.waiting.postMessage('activate'); }, 500);
  }).catch(() => {});
}

/** No scrolling, zooming, selecting or pull-to-refresh. */
export function lockPage() {
  const stop = (e: Event) => e.preventDefault();
  for (const type of ['touchmove', 'gesturestart', 'gesturechange', 'dblclick', 'selectstart']) {
    addEventListener(type, stop, { passive: false });
  }
  if (matchMedia('(pointer: coarse)').matches) addEventListener('contextmenu', stop);
}
