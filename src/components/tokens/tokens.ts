/**
 * IBL Tokens in this dashboard.
 *
 * Reports what the signed-in person does to the token service (token-system-be),
 * which pays it by the rules set in the Token System admin panel:
 *   - the log-in, once a page load (the service pays it once a day);
 *   - each data call: a tab opened, a filter applied, a drill-down, an export…
 * It also keeps the person's balance for the header pill (TokenPill).
 *
 * The person always comes from the sign-in token, never from here. Set
 * VITE_TOKENS_API_URL (…/api); without it nothing is sent and the pill stays
 * hidden. A failure never reaches the person.
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { getToken } from '@/utils/session';

/** This dashboard in the permission codes (ONE_THU.DASHBOARD.<TOOL>.<SECTION>.VIEW). */
export const TOKEN_TOOL = 'SUPPLYCHAIN_PULSE';

export const TOKENS_API_URL = (import.meta.env.VITE_TOKENS_API_URL || '').replace(/\/+$/, '');

/** The data calls the token service knows (its rules' dataCallTypes). */
export type CallType = 'tab' | 'filter' | 'display' | 'drill' | 'search' | 'export' | 'refresh';

export interface TokenStanding {
  balance: number;
  lifetime: number;
  level: string | null;
  /** 2 in a month after a power-user month: every token earned counts twice. */
  multiplier: number;
  /** The last tokens earned here, for the pill's "+n" (at = Date.now()). */
  earned: { amount: number; at: number } | null;
}

let state: TokenStanding | null = null;
const listeners = new Set<() => void>();
const set = (next: TokenStanding) => {
  state = next;
  listeners.forEach((l) => l());
};

async function request(path: string, body?: unknown): Promise<Record<string, unknown> | null> {
  const token = getToken();
  if (!TOKENS_API_URL || !token) return null;
  try {
    const response = await fetch(`${TOKENS_API_URL}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      keepalive: body !== undefined,
    });
    if (!response.ok) return null;
    const json = (await response.json()) as { data?: Record<string, unknown> };
    return json.data ?? null;
  } catch {
    return null;
  }
}

/** A wallet or tracking answer → the pill's figures. */
function take(data: Record<string, unknown> | null) {
  if (!data || typeof data.balance !== 'number') return;
  const earnedNow = typeof data.earned === 'number' ? data.earned : 0;
  set({
    balance: data.balance,
    lifetime: typeof data.lifetime === 'number' ? data.lifetime : state?.lifetime ?? 0,
    level: typeof data.level === 'string' ? data.level : data.level === null ? null : state?.level ?? null,
    multiplier: typeof data.multiplier === 'number' ? data.multiplier : state?.multiplier ?? 1,
    earned: earnedNow > 0 ? { amount: earnedNow, at: Date.now() } : state?.earned ?? null,
  });
}

let started = false;
/** Once a page load, after sign-in: the balance, then the log-in. */
export function startTokens(): void {
  if (started || !TOKENS_API_URL || !getToken()) return;
  started = true;
  void (async () => {
    take(await request('/my/wallet'));
    take(await request('/track/login', { tool: TOKEN_TOOL }));
  })();
}

// The same call again within a few seconds is one call (re-renders, quick double clicks).
const recent = new Map<string, number>();
const SAME_CALL_MS = 3000;

/**
 * One data call on a section of this dashboard. `section` is the permission
 * section it belongs to (e.g. SUMMARY); the service pays only sections the
 * person holds. `detail` says what it was (e.g. "Division: Pharma").
 */
export function reportCall(eventType: CallType, section: string | null | undefined, detail?: string): void {
  if (!TOKENS_API_URL || !section || !getToken()) return;
  const key = `${eventType}|${section}|${detail ?? ''}`;
  const now = Date.now();
  if ((recent.get(key) ?? 0) > now - SAME_CALL_MS) return;
  recent.set(key, now);
  const text = detail?.trim().slice(0, 200) || undefined;
  void request('/track/call', { tool: TOKEN_TOOL, tab: section, eventType, ...(text ? { detail: text } : {}) }).then(take);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
/** The person's tokens, or null until the first answer (or when tokens are off). */
export const useTokenStanding = () => useSyncExternalStore(subscribe, () => state, () => null);

/**
 * Reports a data call whenever `value` changes: a new filter, period or
 * display on screen. The first value seen once `section` is known is where the
 * page started, not a call; pass section null while the value is still loading.
 */
export function useReportChange(eventType: CallType, section: string | null | undefined, value: string, detail?: string): void {
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (!section) return;
    if (seen.current === null) {
      seen.current = value;
      return;
    }
    if (seen.current === value) return;
    seen.current = value;
    reportCall(eventType, section, detail ?? value);
    // detail describes value; it changes with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, section]);
}

/** The section of the tab on screen, for calls made where the tab is not known (a shared table's Export). */
let currentSection: string | null = null;

/** Reports the tab on screen each time it changes, the first one included. */
export function useReportTab(section: string | null | undefined, label: string | undefined): void {
  useEffect(() => {
    currentSection = section ?? null;
    if (section) reportCall('tab', section, label);
  }, [section, label]);
}

/** A data call on the tab on screen (the last one useReportTab saw). */
export function reportHere(eventType: CallType, detail?: string): void {
  reportCall(eventType, currentSection, detail);
}

/**
 * Reports a drill-down each time the stack of detail sheets gets deeper (closing
 * one is not a call). Section undefined: the tab on screen (useReportTab).
 */
export function useReportDrill(section: string | null | undefined, depth: number, label?: string): void {
  const last = useRef(depth);
  useEffect(() => {
    if (depth > last.current) reportCall('drill', section === undefined ? currentSection : section, label);
    last.current = depth;
    // label belongs to the sheet that was opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [depth]);
}
