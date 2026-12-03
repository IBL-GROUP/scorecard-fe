import type { KeyboardEvent, SyntheticEvent } from 'react';

// Anything clickable inside a clickable row: a tick box, a button, a link, a (?) tip.
const CONTROL = 'input,button,select,textarea,a[href],label,summary,[role=button],[role=checkbox],[role=switch],[role=link],[role=menuitem],[data-no-row-click]';

/** True when the click started on a control inside the row, not on the row itself. */
export const fromControl = (e: SyntheticEvent): boolean => {
  const row = e.currentTarget as Element;
  const hit = (e.target as Element | null)?.closest?.(CONTROL);
  return !!hit && hit !== row && row.contains(hit);
};

/**
 * A row's click handler that leaves the controls inside it alone: clicking a
 * tick box, button or link in the row does that thing only and never opens the
 * row (user, 3 Dec 2026). Undefined in → undefined out, so a row that opens
 * nothing stays plain.
 */
export const rowClick = (fn?: (() => void) | false | null) =>
  fn ? (e: SyntheticEvent) => { if (!fromControl(e)) fn(); } : undefined;

/** Enter / Space on the focused row itself (not on a control inside it). */
export const rowKey = (fn?: (() => void) | false | null) =>
  fn
    ? (e: KeyboardEvent) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
          e.preventDefault();
          fn();
        }
      }
    : undefined;
