// A small cross table (branch × class, class × setting…) in Sales Pulse 2.0's table style
// (dsr-fe BreakdownTable): header and Total pinned, rows scroll inside the card, figures
// coloured by their status, and a row opening its detail when `onRow` is given.

import { Box, Flex, Text } from '@chakra-ui/react';
import { useMemo, type ReactNode } from 'react';
import { colors } from '@/constants/theme';
import { ACTIVE_ROW, useOpenedRow } from '@/features/detail';
import { useRowWindow } from '@/features/rowWindow';
import { SortHeader } from '@/ui/table';
import { cellKind, cellValue, isOthersName, sortRows, TITLE_COLUMN, useTableSort } from '@/features/table/useTableSort';
import { rowClick } from '@/utils/rowClick';

export interface MatrixRow {
  name: string;
  /** Shown instead of the name (the name stays the row's key and what onRow gets). */
  label?: ReactNode;
  /** Drawn before the label: a class badge… */
  mark?: ReactNode;
  /** A cell's text, its status colour and, for a heatmap, a soft status fill. */
  cells: { text: string; color?: string; bg?: string }[];
  /** False when this row has nothing further to open (no sheet would add to what the row shows). */
  opens?: boolean;
}

export function MatrixTable({
  cols,
  rows,
  total,
  nameHeader = 'Branch',
  onRow,
}: {
  cols: { key: string; label: ReactNode }[];
  rows: MatrixRow[];
  /** The Total row's cells; none when absent. */
  total?: string[];
  nameHeader?: string;
  onRow?: (name: string) => void;
}) {
  const opened = useOpenedRow();
  const { sort, bind } = useTableSort();
  // Cells arrive formatted ("12.3M", "87%", "No Stock"): a column sorts as numbers when all of it is figures.
  const kinds = useMemo(() => cols.map((_, i) => cellKind(rows.map((r) => r.cells[i]?.text))), [cols, rows]);
  const sorted = useMemo(() => {
    const i = cols.findIndex((c) => c.key === sort?.key);
    if (!sort) return rows;
    if (sort.key === TITLE_COLUMN) return sortRows(rows, sort, 'text', (r) => r.name, (r) => isOthersName(r.name));
    return i < 0 ? rows : sortRows(rows, sort, kinds[i], (r) => cellValue(r.cells[i]?.text, kinds[i]), (r) => isOthersName(r.name));
  }, [cols, rows, sort, kinds]);
  // Callers build rows afresh each render: back to 50 only when the list itself, or its order, changes.
  const win = useRowWindow(sorted, `${rows.length}|${rows[0]?.name}|${rows[rows.length - 1]?.name}|${sort?.key}|${sort?.dir}`);
  const th = { position: 'sticky' as const, top: 0, zIndex: 2, bg: colors.pageBg, px: 3, py: '7px', fontSize: '13px', fontWeight: 700, color: colors.darkText, borderBottom: '1px solid', borderColor: colors.border, whiteSpace: 'nowrap' as const };
  // The name column stays put while the figures scroll under it (opaque, like its row).
  const pin = { position: 'sticky' as const, left: 0 };
  const tot = { position: 'sticky' as const, top: '33px', zIndex: 1, bg: colors.tableTotalStart, px: 3, py: '7px', fontSize: '13px', fontWeight: 700, color: colors.darkText, borderBottom: '1px solid', borderColor: colors.border };
  return (
    <Box h="100%" overflow="auto" border="1px solid" borderColor={colors.border} borderRadius="4px">
      <Box as="table" w="100%" style={{ borderCollapse: 'separate', borderSpacing: 0 }}>
        <thead className="sp-th">
          <tr>
            <SortHeader {...th} {...pin} zIndex={4} {...bind(TITLE_COLUMN, 'text')} label={nameHeader} align="start" />
            {cols.map((c, i) => (
              <SortHeader key={c.key} {...th} {...bind(c.key, kinds[i])} label={c.label} />
            ))}
          </tr>
        </thead>
        <tbody>
          {total && (
            <tr>
              <Box as="td" {...tot} {...pin} zIndex={3}>
                Total
              </Box>
              {total.map((t, i) => (
                <Box as="td" key={i} {...tot} textAlign="center" fontVariantNumeric="tabular-nums">
                  {t}
                </Box>
              ))}
            </tr>
          )}
          {win.rows.map((r) => (
            <Box
              as="tr"
              key={r.name}
              cursor={onRow && r.opens !== false ? 'pointer' : undefined}
              _hover={onRow && r.opens !== false ? { '& td': { bg: opened.isActive(r.name) ? ACTIVE_ROW.bg : colors.hoverBg } } : undefined}
              onClick={rowClick(onRow && r.opens !== false && (() => opened.open(r.name, () => onRow(r.name))))}
              css={opened.isActive(r.name) ? { '& td': { background: ACTIVE_ROW.bg }, '& td:first-of-type': { boxShadow: ACTIVE_ROW.boxShadow } } : undefined}
              aria-current={opened.isActive(r.name) || undefined}
            >
              <Box as="td" {...pin} zIndex={1} bg={colors.cardBg} px={3} py="7px" fontSize="13px" borderBottom="1px solid" borderColor={colors.sunkBg} color={onRow && r.opens !== false ? colors.brand : colors.darkText} fontWeight={opened.isActive(r.name) ? 600 : undefined} maxW="280px">
                <Flex align="center" gap={2} minW={0}>
                  {r.mark}
                  <Text as="span" truncate title={r.name}>
                    {r.label ?? r.name}
                  </Text>
                </Flex>
              </Box>
              {r.cells.map((c, i) => (
                <Box as="td" key={i} px={3} py="7px" fontSize="13px" textAlign="center" fontVariantNumeric="tabular-nums" fontWeight={c.color ? 600 : 400} color={c.color ?? colors.bodyText} bg={c.bg} borderBottom="1px solid" borderColor={colors.sunkBg} whiteSpace="nowrap">
                  {c.text}
                </Box>
              ))}
            </Box>
          ))}
          {win.markerRow(cols.length + 1)}
        </tbody>
      </Box>
    </Box>
  );
}
