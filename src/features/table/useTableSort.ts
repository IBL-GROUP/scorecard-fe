// One sorting rule for every table in OneThunder: a column sorts numbers high to low and text
// A to Z on the first click, the other way on the second, and back to the table's own order on
// the third. Total rows are never passed in, and Others / Unmapped rows stay last.

import { isValidElement, useCallback, useState, type ReactNode } from 'react';
import { byName } from '@/ui/byName';

/** The sort key of a table's first (title) column. */
export const TITLE_COLUMN = '__title';
export type SortKind = 'number' | 'text';
export interface SortState {
  key: string;
  dir: 1 | -1;
}

/** A column header's sort props, as SortHeader takes them. */
export interface SortBinding {
  active: boolean;
  dir: 1 | -1;
  onSort: () => void;
}

export function useTableSort() {
  const [sort, setSort] = useState<SortState | null>(null);
  const toggle = useCallback(
    (key: string, kind: SortKind) =>
      setSort((s) => {
        const first = kind === 'number' ? -1 : 1;
        if (s?.key !== key) return { key, dir: first };
        return s.dir === first ? { key, dir: first === 1 ? -1 : 1 } : null;
      }),
    []
  );
  const bind = (key: string, kind: SortKind): SortBinding => ({
    active: sort?.key === key,
    dir: sort?.key === key ? sort.dir : 1,
    onSort: () => toggle(key, kind),
  });
  return { sort, bind };
}

const OTHERS = new Set(['others', 'other', 'other / unmapped', 'unassigned', 'class others', 'class other', 'null']);
/** The catch-all row of a table ("Others", "Other / Unmapped"): last whatever the sort. */
export const isOthersName = (name: string) => OTHERS.has(name.trim().toLowerCase());

/** The rows ordered by one column; `rows` itself when no sort is on. */
export function sortRows<T>(
  rows: readonly T[],
  sort: SortState | null,
  kind: SortKind,
  value: (r: T) => string | number | null | undefined,
  isLast?: (r: T) => boolean
): T[] {
  if (!sort) return rows as T[];
  const main: { r: T; v: string | number | null | undefined }[] = [];
  const tail: T[] = [];
  for (const r of rows) {
    if (isLast?.(r)) tail.push(r);
    else main.push({ r, v: value(r) });
  }
  const num = (v: string | number | null | undefined) => (v == null || Number.isNaN(Number(v)) ? -Infinity : Number(v));
  main.sort((a, b) => {
    if (kind === 'number') {
      const x = num(a.v);
      const y = num(b.v);
      return (x === y ? 0 : x < y ? -1 : 1) * sort.dir;
    }
    return byName(String(a.v ?? ''), String(b.v ?? '')) * sort.dir;
  });
  return [...main.map((m) => m.r), ...tail];
}

// ── Tables whose cells are already formatted ("1,234.5M", "87.3%", "12 d", "No Stock") ──

const FIGURE = /^([-+]?)\s*(\d[\d,]*(?:\.\d+)?)\s*([KMB])?\s*(?:%|d|days|pts|units?)?$/i;
const SCALE: Record<string, number> = { K: 1e3, M: 1e6, B: 1e9 };
const BLANK = new Set(['', '—', '-', '–', 'n/a', 'no stock', 'no budget', 'no target', 'no data', 'new']);

/** What a cell shows, as text. */
export function cellText(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(cellText).join('');
  if (isValidElement(node)) {
    const p = node.props as { text?: unknown; v?: unknown; children?: ReactNode };
    if (typeof p.text === 'string') return p.text;
    if (typeof p.v === 'number') return String(p.v);
    return cellText(p.children);
  }
  return '';
}

/** The number in a formatted cell; null for a dash or a word ("No Stock"). */
export function figureOf(text: string): number | null {
  const m = FIGURE.exec(text.trim().replace(/−/g, '-'));
  if (!m) return null;
  const n = Number(m[2].replace(/,/g, '')) * (SCALE[m[3]?.toUpperCase()] ?? 1);
  return m[1] === '-' ? -n : n;
}

/** A column of formatted cells sorts as numbers when every cell is a figure or a blank/"No …" mark. */
export function cellKind(cells: ReactNode[]): SortKind {
  let figures = 0;
  for (const c of cells) {
    const t = cellText(c).trim();
    if (figureOf(t) != null) figures++;
    else if (!BLANK.has(t.toLowerCase())) return 'text';
  }
  return figures > 0 ? 'number' : 'text';
}

/** A formatted cell's sort value for its column's kind. */
export const cellValue = (node: ReactNode, kind: SortKind): string | number | null => {
  const t = cellText(node).trim();
  return kind === 'number' ? figureOf(t) : t;
};
