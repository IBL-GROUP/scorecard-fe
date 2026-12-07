import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';

/**
 * The wall screen: Supply Chain Pulse opened with ?screen=1 on a large touch screen.
 * Summary only, laid out as the user's screen design, drawn with the
 * dashboard's own cards; the period picker and the drill sheets work as on the
 * desktop page (user, 7 Dec 2026).
 *
 * Read once at start-up. The flag is kept for this browser tab, so a trip
 * through the portal's sign-in (or a reload) comes back to the screen; ?screen=0
 * switches it off again.
 */
export const SCREEN_MODE: boolean = (() => {
  const KEY = 'ot-screen';
  const param = new URLSearchParams(window.location.search).get('screen');
  try {
    if (param === '1') sessionStorage.setItem(KEY, '1');
    if (param === '0') sessionStorage.removeItem(KEY);
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return param === '1';
  }
})();

// The whole page is zoomed so a 16:9 screen shows it as a 1440px laptop would,
// only bigger: 1.33× on a 1080p TV, 2.67× on a 4K panel at 100% scaling.
// Popovers and drill sheets are inside the page, so they grow with it.
if (SCREEN_MODE) {
  const setZoom = () => {
    const z = Math.max(1, Math.min(window.innerWidth, (window.innerHeight * 16) / 9) / 1440);
    document.documentElement.style.zoom = String(z);
    // The page's height in zoomed pixels. Browsers differ on whether 100vh is
    // zoomed too, so the height is worked out here rather than from vh.
    document.documentElement.style.setProperty('--screen-h', `${window.innerHeight / z}px`);
  };
  setZoom();
  window.addEventListener('resize', setZoom);
  // A fixed page: nothing scrolls the window, and no scrollbar shows anywhere
  // (a long list still moves with a finger).
  const style = document.createElement('style');
  style.textContent =
    'html,body{overflow:hidden!important;height:100%}*{scrollbar-width:none!important}*::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}';
  document.head.appendChild(style);
}

/** The full screen height inside the zoomed page. */
export const SCREEN_HEIGHT = 'var(--screen-h, 100vh)';

const REFRESH_MS = 5 * 60_000;
const IDLE_MS = 3 * 60_000;

/**
 * Keeps a screen nobody touches current: fresh figures every 5 minutes (the
 * figures on screen stay until the new ones arrive), a reload when the date
 * changes so the period moves to the new day, and after 3 minutes without a
 * touch `onIdle` (close any drill sheet, back to the current period).
 */
export function useScreenRuntime(onIdle: () => void, enabled = SCREEN_MODE) {
  const queryClient = useQueryClient();
  const idle = useRef(onIdle);
  idle.current = onIdle;

  useEffect(() => {
    if (!enabled) return;
    const today = new Date().toDateString();
    const refresh = window.setInterval(() => {
      if (new Date().toDateString() !== today) {
        window.location.reload();
        return;
      }
      void queryClient.invalidateQueries();
    }, REFRESH_MS);
    return () => window.clearInterval(refresh);
  }, [queryClient, enabled]);

  useEffect(() => {
    if (!enabled) return;
    const fire = () => idle.current();
    let timer = window.setTimeout(fire, IDLE_MS);
    const touched = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(fire, IDLE_MS);
    };
    window.addEventListener('pointerdown', touched, { passive: true });
    window.addEventListener('keydown', touched);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', touched);
      window.removeEventListener('keydown', touched);
    };
  }, [enabled]);
}

/**
 * How many on-screen pixels one CSS pixel of a fixed box covers under the
 * screen's zoom (1 off the screen). Browsers differ on whether
 * getBoundingClientRect is zoomed, so it is measured: a fixed probe at
 * left 100px, read back. Pop-ups placed from a measured rect divide by it
 * (a (?) tip or a menu otherwise lands away from its button).
 */
export function fixedScale(): number {
  if (!SCREEN_MODE) return 1;
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;left:100px;top:0;width:1px;height:1px;visibility:hidden;pointer-events:none';
  document.body.appendChild(probe);
  const scale = probe.getBoundingClientRect().left / 100 || 1;
  probe.remove();
  return scale;
}
