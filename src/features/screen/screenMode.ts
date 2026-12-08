import { useEffect, useRef } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';

/**
 * The wall screen: Supply Chain Pulse opened with ?screen=1 on a large touch screen.
 * Summary only, laid out as the user's screen design, drawn with the
 * dashboard's own cards; the period picker and the drill sheets work as on the
 * desktop page (user, 7 Dec 2026).
 *
 * Only the link decides (user, 8 Dec 2026): ?screen=1 is the screen, the
 * plain address is the normal dashboard, as the usage report's screen works.
 * The parameter stays in the address through the portal's sign-in and on
 * reload. Read once at start-up.
 */
export const SCREEN_MODE: boolean = (() => {
  try {
    // Earlier builds remembered the screen for the browser tab; forget that.
    sessionStorage.removeItem('ot-screen');
  } catch {
    /* storage blocked */
  }
  return new URLSearchParams(window.location.search).get('screen') === '1';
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

/** How often the screen looks at the clock for 12:00 AM / 12:00 PM. */
const CLOCK_MS = 60_000;
const IDLE_MS = 3 * 60_000;

/**
 * Fetches every query on screen again WITHOUT marking it as loading: each one's
 * own request is run here and its answer put straight into the cache, so the
 * cards keep their figures and swap them for the new ones in place, never a
 * skeleton (user, 8 Dec 2026: the screen must not look like it refreshes). A
 * request that fails leaves its figures as they are, for the next round.
 */
async function refreshQuietly(queryClient: QueryClient) {
  // A query already loading (a period that just changed) is left to finish.
  const queries = queryClient.getQueryCache().findAll({ type: 'active' }).filter((q) => q.state.fetchStatus !== 'fetching');
  await Promise.all(
    queries.map(async (query) => {
      const queryFn = query.options.queryFn;
      if (typeof queryFn !== 'function') return;
      try {
        const data = await queryFn({
          queryKey: query.queryKey,
          signal: new AbortController().signal,
          meta: query.meta,
          client: queryClient,
        } as unknown as Parameters<typeof queryFn>[0]);
        queryClient.setQueryData(query.queryKey, data);
      } catch {
        /* keep what is on screen */
      }
    })
  );
}

/** "2026-12-08 AM" / "2026-12-08 PM": which half of which day it is now. */
const halfDay = (d = new Date()) => `${d.toDateString()} ${d.getHours() < 12 ? 'AM' : 'PM'}`;

/**
 * Keeps a screen nobody touches current: fresh figures twice a day, at 12:00 AM
 * and 12:00 PM (the data is not live: user, 8 Dec 2026), put in place quietly
 * (above); at 12:00 AM also `onNewDay` (move the period to the new day, no page
 * reload); and after 3 minutes without a touch `onIdle` (close any drill sheet,
 * back to the current period). The clock is read every minute and compared, so
 * a screen whose browser slept through 12:00 catches up as it wakes.
 */
export function useScreenRuntime(onIdle: () => void, onNewDay: () => void = onIdle, enabled = SCREEN_MODE) {
  const queryClient = useQueryClient();
  const idle = useRef(onIdle);
  idle.current = onIdle;
  const newDay = useRef(onNewDay);
  newDay.current = onNewDay;

  useEffect(() => {
    if (!enabled) return;
    let today = new Date().toDateString();
    let half = halfDay();
    let busy = false;
    const refresh = window.setInterval(() => {
      const now = halfDay();
      if (now === half) return;
      half = now;
      if (new Date().toDateString() !== today) {
        today = new Date().toDateString();
        // The period moves to the new day (its figures load as a new period).
        newDay.current();
      }
      if (busy) return;
      busy = true;
      // A beat later, so a period that just moved has started its own load.
      window.setTimeout(() => {
        void refreshQuietly(queryClient).finally(() => {
          busy = false;
        });
      }, 2_000);
    }, CLOCK_MS);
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
