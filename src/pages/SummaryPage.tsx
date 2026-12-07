// Summary tab: 1.0's Summary in Sales Pulse 2.0's style. The order follows 1.0
// (user request, 18 Nov 2026): KPI cards, then Sales, then Inventory, then the
// accuracy cards. Like Sales Pulse, a full-HD desktop shows it all without
// scrolling: cards fill the screen, scroll inside and expand with ⤢. Every 1.0 figure is here (Sales Summary, Benchmark, Cover
// Days TP / EFP, Budget Accuracy TSCL and Forecast Accuracy IBL with their
// donut, days gone, month plan and three-month class history, Forecast vs
// Budget), plus what the same data supports: sales mix, range activation,
// run-rate required, coverage, excess and shortfall.

import { Box, Flex, Grid, Skeleton, Text } from '@chakra-ui/react';
import { useState } from 'react';
import { KpiTile, type KpiTileProps } from '@/ui/kpi-card';
import { ChartCard } from '@/ui/chart-card';
import { BarChart } from '@/ui/charts';
import { Overlay } from '@/ui/overlay';
import { BreakdownBars, BreakdownTable } from '@/ui/breakdown';
import { SharePie } from '@/ui/breakdown/SharePie';
import { ClassMark } from '@/ui/class-badge';
import { Segmented } from '@/ui/segmented';
import { SortHeader } from '@/ui/table';
import { sortRows, TITLE_COLUMN, useTableSort } from '@/features/table/useTableSort';
import { colors, fmt1, formatCompact } from '@/constants/theme';
import { clsColor } from '@/constants/classColors';
import { SUMMARY_HELP, helpFor, type HelpText } from '@/constants/help';
import { byClassCode, num, withEveryClass, type CategoryAccuracyRow, type DailyAccuracyRow, type IblVsTsclRow, type SalesSummaryRow, type SalesTypeRow, type TotalSkuRow } from '@/api/types';
import { useStore } from '@/features/store';
import { rowsOf, type DashboardData } from '@/features/data';
import { plan, status, stock, trust } from '@/features/derive';
import { categoryCells, classHistory, projectedMonthEnd, salesSummary, salesTypeSplit } from '@/features/kpis';
import { COMPARE_ON, addDays, monthLabel, periodTag, todayIso } from '@/features/period';
import { useDetail } from '@/features/detail';
import { useFitScreen } from '@/features/fit';
import { rag } from '@/features/kpiThresholds';
import { rowClick, rowKey } from '@/utils/rowClick';

const clsName = (c: string) => (c === 'Others' ? 'Other' : `Class ${c}`);
const clsOf = (name: string) => (name === 'Other' ? 'Others' : name.replace(/^Class /, ''));
const byClass = byClassCode;
const fmt = (n: number) => formatCompact(n);
const pct = (n: number | null | undefined) => (n == null ? '—' : `${fmt1(n)}%`);
const closingLabel = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** Achievement against pace: on or ahead of the days gone = good, within 80% of it = close, else behind. */
const paceInk = (achPct: number | null, daysPct: number) =>
  achPct == null ? colors.mutedText : achPct >= daysPct ? colors.good : achPct >= daysPct * 0.8 ? colors.warn : colors.bad;

/** One labelled figure. */
function Figure({ label, value, ink, small }: { label: string; value: string; ink?: string; small?: boolean }) {
  return (
    <Box minW={0} textAlign="center">
      <Text fontSize="11px" fontWeight={700} letterSpacing=".05em" textTransform="uppercase" color={colors.mutedText} whiteSpace="nowrap">
        {label}
      </Text>
      <Text fontSize={small ? '13px' : '15px'} fontWeight={700} color={ink ?? colors.darkText} fontVariantNumeric="tabular-nums" whiteSpace="nowrap">
        {value}
      </Text>
    </Box>
  );
}

/**
 * The 1.0 gauge as a Sales Pulse ring: the arc is the share of the month's
 * plan achieved; the tick is where pace says it should be (days gone).
 * Green on or ahead of pace, amber close, red behind.
 */
function PaceRing({ achPct, daysPct, size = 104 }: { achPct: number | null; daysPct: number; size?: number }) {
  const stroke = 16;
  const r = (size - stroke) / 2 - 4;
  const c = size / 2;
  const circ = 2 * Math.PI * r;
  const shown = Math.max(0, Math.min(100, achPct ?? 0));
  const ink = paceInk(achPct, daysPct);
  const tickA = (daysPct / 100) * 2 * Math.PI - Math.PI / 2;
  const tick = (k: number) => ({ x: c + (r + k) * Math.cos(tickA), y: c + (r + k) * Math.sin(tickA) });
  const t1 = tick(-stroke / 2 - 4);
  const t2 = tick(stroke / 2 + 4);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} style={{ height: "100%", width: "auto", aspectRatio: "1" }} role="img" aria-label={`${pct(achPct)} of the month achieved; ${daysPct}% of the days gone`}>
      <circle cx={c} cy={c} r={r} fill="none" stroke={colors.sunkBg} strokeWidth={stroke} />
      {achPct != null && (
        <circle
          cx={c}
          cy={c}
          r={r}
          fill="none"
          stroke={ink}
          strokeWidth={stroke}
          strokeDasharray={`${(shown / 100) * circ} ${circ}`}
          strokeLinecap="butt"
          transform={`rotate(-90 ${c} ${c})`}
        />
      )}
      <line x1={t1.x} y1={t1.y} x2={t2.x} y2={t2.y} stroke={colors.darkText} strokeWidth={3} strokeLinecap="round" />
      <text x={c} y={c} textAnchor="middle" dominantBaseline="central" fontSize="18" fontWeight="700" fill={colors.darkText}>
        {pct(achPct)}
      </text>
    </svg>
  );
}

interface AccuracyFigures {
  noun: 'target' | 'budget';
  monthPlan: number | null;
  planToDate: number | null;
  achieved: number | null;
  monthPct: number | null;
  /** Achievement against the plan due so far. */
  toDatePct: number | null;
  /** Where the month lands at the current daily rate, % of the month plan (null when the month is not running). */
  projectedPct: number | null;
  /** Sales needed per remaining day, and the current daily rate. */
  required: number | null;
  current: number | null;
  daysPct: number;
  daysText: string;
}

/** The card's left column: days gone and plan to date, the pace ring, the month plan and what was achieved, then where it is heading. */
function AccuracySummary({ noun, monthPlan, planToDate, achieved, monthPct, toDatePct, projectedPct, required, current, daysPct, daysText }: AccuracyFigures) {
  const gap = monthPct == null ? null : monthPct - 100;
  const Noun = noun === 'budget' ? 'Budget' : 'Target';
  return (
    <Flex direction="column" align="center" justify="space-evenly" gap="4px" minW={0} minH={0} h="100%" overflow="hidden">
      <Grid templateColumns="1fr 1fr" gap={2} w="100%" flexShrink={0} bg={colors.pageBg} borderRadius="4px" px={2} py="4px">
        <Figure label="Days gone" value={`${daysPct}%`} small />
        <Figure label={`${Noun} to date`} value={planToDate == null ? '—' : fmt(planToDate)} small />
      </Grid>
      {/* Never squeezed by a short card. The tick marks the pace: where the days gone say it should be. */}
      <Flex flex="1 1 0" minH="100px" maxH="150px" w="100%" justify="center" title={`${daysText}: the tick marks where the month should be by now`}>
        <PaceRing achPct={monthPct} daysPct={daysPct} />
      </Flex>
      <Grid templateColumns="1fr 1px 1fr" gap={2} w="100%" flexShrink={0} alignItems="center">
        <Figure label={`Month ${noun}`} value={monthPlan == null ? '—' : fmt(monthPlan)} small />
        <Box bg={colors.border} h="28px" />
        <Figure label="Achieved" value={achieved == null ? '—' : fmt(achieved)} ink={colors.sales} small />
      </Grid>
      {gap != null && (
        <Text fontSize="12px" fontWeight={700} color={gap >= 0 ? colors.good : colors.bad} fontVariantNumeric="tabular-nums">
          {gap >= 0 ? '▲' : '▼'} {fmt1(Math.abs(gap))}% {gap >= 0 ? 'Above' : 'Below'} {Noun}
        </Text>
      )}
      {/* Where the month stands and where it is heading: achievement so far, the
          month-end estimate at today's daily rate, and the daily sales still needed. */}
      <Grid templateColumns="repeat(3, minmax(0, 1fr))" gap={1} w="100%" flexShrink={0} borderTop="1px solid" borderColor={colors.sunkBg} pt="6px">
        <Figure label="To date" value={pct(toDatePct)} ink={paceInk(toDatePct, 100)} small />
        <Figure
          label="Month end"
          value={pct(projectedPct)}
          ink={projectedPct == null ? undefined : projectedPct >= 100 ? colors.good : projectedPct >= 90 ? colors.warn : colors.bad}
          small
        />
        <Box title={current == null ? undefined : `Running ${fmt(current)} a day`}>
          <Figure label="Need / day" value={required == null ? '—' : fmt(required)} ink={required != null && current != null && required > current ? colors.bad : colors.good} small />
        </Box>
      </Grid>
    </Flex>
  );
}

/**
 * The wall screen's left column (the user's screen design): the ring with what
 * was achieved beside it, then the month plan, plan to date, achievement to
 * date and what is needed a day.
 */
function ScreenAccuracySummary({ noun, monthPlan, planToDate, achieved, monthPct, toDatePct, required, current, daysPct }: AccuracyFigures) {
  const Noun = noun === 'budget' ? 'Budget' : 'Target';
  return (
    <Flex direction="column" justify="center" gap={2} minW={0} minH={0} h="100%" overflow="hidden">
      <Flex align="center" gap={4} flex="1 1 0" minH="64px" maxH="110px" py="2px">
        <PaceRing achPct={monthPct} daysPct={daysPct} />
        <Box minW={0}>
          <Text fontSize="11px" fontWeight={700} letterSpacing=".05em" textTransform="uppercase" color={colors.mutedText}>
            Achieved
          </Text>
          <Text fontSize="24px" fontWeight={700} color={colors.sales} fontVariantNumeric="tabular-nums" whiteSpace="nowrap">
            {achieved == null ? '—' : fmt(achieved)}
          </Text>
        </Box>
      </Flex>
      <Grid templateColumns="1fr 1fr" gap={1} bg={colors.pageBg} borderRadius="4px" px={3} py="6px" flexShrink={0}>
        <Figure label={`Month ${noun}`} value={monthPlan == null ? '—' : fmt(monthPlan)} small />
        <Figure label={`${Noun} to date`} value={planToDate == null ? '—' : fmt(planToDate)} small />
        <Figure label="To date" value={pct(toDatePct)} ink={paceInk(toDatePct, 100)} small />
        <Box title={current == null ? undefined : `Running ${fmt(current)} a day`}>
          <Figure label="Need / day" value={required == null ? '—' : fmt(required)} ink={required != null && current != null && required > current ? colors.bad : colors.good} small />
        </Box>
      </Grid>
    </Flex>
  );
}

/** One day gone: its sales. */
interface DayPoint {
  day: string;
  sales: number;
}

/**
 * Budget Accuracy TSCL / Forecast Accuracy IBL, the 1.0 cards: days gone and
 * the plan to date on top, the ring with the month plan and what was
 * achieved, then the 1.0 class chart (achievement per class, three months).
 * ⤢ opens it full size with the days gone day by day (AccuracyDays).
 */
function AccuracyCard({
  title,
  help,
  history,
  loading,
  onPick,
  days,
  dailyLoading,
  basis,
  screen = false,
  ...figures
}: AccuracyFigures & {
  /** The wall screen's layout (ScreenAccuracySummary; classes with no figures named, not drawn). */
  screen?: boolean;
  title: string;
  help: HelpText | undefined;
  history: ReturnType<typeof classHistory>;
  loading: boolean;
  onPick: (cls: string) => void;
  /** The days gone, one point each (empty for a window over one month). */
  days: DayPoint[];
  dailyLoading: boolean;
  basis: 'TP' | 'EFP';
}) {
  const [open, setOpen] = useState(false);
  // A class with no figure in any of the three months is named in the header, not drawn.
  const withData = history.rows.filter((r) => history.months.some((m) => r[m] != null));
  const noData = history.rows.filter((r) => !withData.includes(r)).map((r) => (String(r.cls) === 'Others' ? 'Other' : String(r.cls)));
  return (
    <ChartCard
      title={title}
      help={help}
      isLoading={loading}
      colSpan={1}
      onExpand={() => setOpen(true)}
      headerRight={
        screen && noData.length > 0 ? (
          <Text fontSize="13px" color={colors.mutedText} whiteSpace="nowrap">
            {noData.join(', ')}: No Data
          </Text>
        ) : undefined
      }
    >
      <Grid templateColumns={{ base: '1fr', md: '236px minmax(0, 1fr)' }} gap={4} h="100%" minH={0}>
        {screen ? <ScreenAccuracySummary {...figures} /> : <AccuracySummary {...figures} />}
        <Box minH={{ base: '240px', lg: 0 }} minW={0}>
          <ClassHistoryChart history={screen ? { ...history, rows: withData } : history} onPick={onPick} />
        </Box>
      </Grid>
      {open && (
        <AccuracyDays title={title} figures={figures} days={days} loading={dailyLoading} basis={basis} history={history} onPick={onPick} onClose={() => setOpen(false)} />
      )}
    </ChartCard>
  );
}

/** The 1.0 class chart: achievement per class over three months. */
function ClassHistoryChart({ history, onPick }: { history: ReturnType<typeof classHistory>; onPick: (cls: string) => void }) {
  const [m0, m1, m2] = history.months;
  const data = history.rows.map((r) => ({ name: clsName(String(r.cls)), [m0]: r[m0] ?? 0, [m1]: r[m1] ?? 0, [m2]: r[m2] ?? 0 }));
  return (
    <BarChart
      data={data}
      xKey="name"
      bars={[
        { key: m0, label: monthLabel(m0), color: colors.borderStrong },
        { key: m1, label: monthLabel(m1), color: colors.prior },
        { key: m2, label: monthLabel(m2), color: colors.current },
      ]}
      compact
      showLabels
      orientation="vertical"
      labelFormatter={(v) => `${fmt1(v)}%`}
      yTickFormatter={(v) => `${v}%`}
      referenceValue={100}
      referenceLabel="100%"
      onBarClick={(n) => onPick(clsOf(n))}
      height="100%"
    />
  );
}

/**
 * The accuracy card full size: the card as it is (summary and class chart),
 * with each day gone as a column under it.
 */
function AccuracyDays({
  title,
  figures,
  days,
  loading,
  basis,
  history,
  onPick,
  onClose,
}: {
  title: string;
  figures: AccuracyFigures;
  days: DayPoint[];
  loading: boolean;
  basis: 'TP' | 'EFP';
  history: ReturnType<typeof classHistory>;
  onPick: (cls: string) => void;
  onClose: () => void;
}) {
  return (
    <Overlay title={title} subtitle={figures.daysText} onClose={onClose}>
      <Flex direction="column" gap={4} h="min(760px, 82vh)" minH={0}>
        <Grid templateColumns={{ base: '1fr', md: '236px minmax(0, 1fr)' }} gap={4} flex="1 1 0" minH={0}>
          <AccuracySummary {...figures} />
          <Box minH={{ base: '240px', lg: 0 }} minW={0}>
            <ClassHistoryChart history={history} onPick={onPick} />
          </Box>
        </Grid>
        <Flex direction="column" flex="1 1 0" minH="220px" minW={0}>
          <Text fontSize="16px" fontWeight={700} color={colors.cardAccent} mb={2}>
            Day By Day ({basis})
          </Text>
          <Box flex="1 1 0" minH={0}>
            {loading ? (
              <Skeleton h="100%" borderRadius="6px" />
            ) : days.length ? (
              <BarChart
                data={days.map((d) => ({ name: d.day.slice(8, 10), sales: d.sales }))}
                xKey="name"
                bars={[{ key: 'sales', label: `Sales ${basis}`, color: colors.current }]}
                orientation="vertical"
                showLabels
                labelFormatter={(v) => fmt(v)}
                yTickFormatter={(v) => fmt(v)}
                height="100%"
              />
            ) : (
              <Flex h="100%" align="center" justify="center">
                <Text fontSize="13px" color={colors.mutedText}>
                  Day by day covers one month; pick a single month to see it.
                </Text>
              </Flex>
            )}
          </Box>
        </Flex>
      </Flex>
    </Overlay>
  );
}

/** A card's view (Table / Bars / Pie…), remembered in this browser as Sales Pulse 2.0 does. */
function useKeptView<T extends string>(key: string, allowed: readonly T[], fallback: T): [T, (v: string) => void] {
  const [v, setV] = useState<T>(() => {
    try {
      const kept = localStorage.getItem(key) as T | null;
      return kept && allowed.includes(kept) ? kept : fallback;
    } catch {
      return fallback;
    }
  });
  const set = (next: string) => {
    setV(next as T);
    try {
      localStorage.setItem(key, next);
    } catch {
      /* ignore */
    }
  };
  return [v, set];
}

/**
 * 1.0 Benchmark + Cover Days cards as one table, drawn exactly like the
 * BreakdownTable of the cards beside it (Sales Pulse 2.0): header and Total
 * pinned at the top, the same row height, fonts and colours, and each class
 * as its badge and name.
 */
function StockByClass({ d, basis, onPick, screen = false }: { d: ReturnType<typeof stock> & { range: TotalSkuRow[] }; basis: 'TP' | 'EFP'; onPick: (cls: string) => void; screen?: boolean }) {
  const rows = [...d.cls].sort((a, b) => byClass(a.cls, b.cls));
  const skus = (c: string) => num(d.range.find((r) => (r.classification || 'Others') === c)?.count ?? null);
  // The Total counts the classes this table shows (they follow the Class filter),
  // not the whole item list: with "Other" picked it was still all 311.
  const totalSkus = rows.reduce((a, r) => a + (skus(r.cls) ?? 0), 0);
  const total = d.total;
  // Each figure column at least as wide as its heading or values, so no heading is cut (user, 26 Nov 2026).
  // The wall screen's design: Class, SKUs, Threshold, Cover Days, Value, Units (no Benchmark).
  const order = screen ? ['skus', 'th', 'cd', 'value', 'units'] : ['bm', 'th', 'skus', 'cd', 'value', 'units'];
  const LABEL: Record<string, string> = { bm: 'Benchmark', th: 'Threshold', skus: 'SKUs', cd: 'Cover Days', value: 'Value', units: 'Units' };
  const tpl = `minmax(64px, 1fr) repeat(${order.length}, minmax(max-content, 1fr))`;
  const head = [{ key: TITLE_COLUMN, label: screen ? 'Class' : 'Name' }, ...order.map((k) => ({ key: k, label: LABEL[k] }))];
  // The class order until a header is clicked; Others stays last.
  const { sort, bind } = useTableSort();
  const figure: Record<string, (r: (typeof rows)[number]) => number | string | null> = {
    [TITLE_COLUMN]: (r) => r.cls,
    bm: (r) => r.bm,
    th: (r) => r.th,
    skus: (r) => skus(r.cls),
    cd: (r) => (basis === 'TP' ? r.cd : r.cdEfp),
    value: (r) => (basis === 'TP' ? r.invTp : r.invCost),
    units: (r) => r.qty,
  };
  const shown = sort && figure[sort.key] ? sortRows(rows, sort, sort.key === TITLE_COLUMN ? 'text' : 'number', figure[sort.key], (r) => r.cls === 'Others') : rows;
  const totalCover = basis === 'TP' ? d.totalCd : num(total?.cover_days_efp ?? null);
  // BreakdownTable's cell, row and header styles.
  const cell = (isTotal: boolean) => ({
    textAlign: 'center' as const,
    fontVariantNumeric: 'tabular-nums',
    fontSize: '13px',
    whiteSpace: 'nowrap' as const,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    color: colors.bodyText,
    fontWeight: isTotal ? 700 : 400,
  });
  const row = { display: 'grid', gridTemplateColumns: tpl, columnGap: 2, rowGap: 2, px: 3 } as const;
  const days = (n: number | null) => (n == null ? '—' : `${fmt1(n)} d`);
  return (
    <Box border="1px solid" borderColor={colors.border} borderRadius="4px" overflow="hidden" h="100%" minH={0}>
      <Box maxH="100%" h="100%" overflowY="auto" overflowX="hidden">
        <Box position="sticky" top={0} zIndex={1}>
          <Box {...row} className="sp-pin sp-th" py="8px" borderBottom="1px solid" borderColor={colors.border}>
            {head.map((h, i) => (
              <SortHeader as="div" key={h.key} {...bind(h.key, h.key === TITLE_COLUMN ? 'text' : 'number')} label={h.label} align={i ? 'center' : 'start'} overflow="hidden" textOverflow="ellipsis" />
            ))}
          </Box>
          <Box {...row} className="sp-pin" py="8px" bg={colors.pageBg} borderBottom="1px solid" borderColor={colors.border}>
            <Box {...cell(true)} textAlign="start" color={colors.darkText}>
              Total
            </Box>
            {order.map((k) =>
              k === 'bm' ? (
                <Box key={k} {...cell(true)} title="Benchmark weighted by each class's daily target">
                  {days(d.wBm)}
                </Box>
              ) : k === 'th' ? (
                <Box key={k} {...cell(true)} color={colors.mutedText}>
                  —
                </Box>
              ) : k === 'skus' ? (
                <Box key={k} {...cell(true)}>{totalSkus.toLocaleString('en-US')}</Box>
              ) : k === 'cd' ? (
                <Box key={k} {...cell(true)} color={colors.sales}>
                  {days(totalCover)}
                </Box>
              ) : k === 'value' ? (
                <Box key={k} {...cell(true)}>{fmt(num(basis === 'TP' ? total?.inv_val ?? null : total?.inv_val_efp ?? null) ?? 0)}</Box>
              ) : (
                <Box key={k} {...cell(true)}>{(num(total?.quantity ?? null) ?? 0).toLocaleString('en-US')}</Box>
              ),
            )}
          </Box>
        </Box>
        {shown.map((r) => {
          const cd = basis === 'TP' ? r.cd : r.cdEfp;
          const below = r.th != null && r.cd != null && r.cd < r.th;
          return (
            <Box
              key={r.cls}
              {...row}
              className="sp-pin"
              py="7px"
              borderBottom="1px solid"
              borderColor={colors.sunkBg}
              bg={colors.cardBg}
              _hover={{ bg: colors.hoverBg }}
              css={{ '&:hover .bd-name': { textDecoration: 'underline' } }}
              cursor="pointer"
              role="button"
              tabIndex={0}
              title={`Open ${clsName(r.cls)}`}
              onClick={rowClick(() => onPick(r.cls))}
              onKeyDown={rowKey(() => onPick(r.cls))}
            >
              <Box {...cell(false)} className="bd-name" textAlign="start" color={colors.brand} display="flex" alignItems="center" gap={2}>
                <ClassMark label={clsName(r.cls)} />
              </Box>
              {order.map((k) =>
                k === 'bm' ? (
                  <Box key={k} {...cell(false)}>{days(r.bm)}</Box>
                ) : k === 'th' ? (
                  <Box key={k} {...cell(false)}>{days(r.th)}</Box>
                ) : k === 'skus' ? (
                  <Box key={k} {...cell(false)}>{skus(r.cls)?.toLocaleString('en-US') ?? '—'}</Box>
                ) : k === 'cd' ? (
                  <Box key={k} {...cell(false)} fontWeight={600} color={below ? colors.bad : colors.sales} title={below ? 'Below threshold' : undefined}>
                    {days(cd)}
                  </Box>
                ) : k === 'value' ? (
                  <Box key={k} {...cell(false)}>{fmt(basis === 'TP' ? r.invTp : r.invCost)}</Box>
                ) : (
                  <Box key={k} {...cell(false)}>{r.qty.toLocaleString('en-US')}</Box>
                ),
              )}
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}

/**
 * `screen`: the wall screen (?screen=1), laid out as the user's screen design
 * with these same cards: Sales, Inventory and Days gone tiles, then Sales
 * Summary beside Benchmark & cover days, then the two accuracy cards (user, 7 Dec 2026).
 */
export function SummaryPage({ data, screen = false }: { data: DashboardData; screen?: boolean }) {
  const d = data.tabs.revenue;
  const detail = useDetail();
  const openClass = (cls: string) => detail.open({ kind: 'class', cls });
  const [basis, setBasis] = useState<'TP' | 'EFP'>('TP');
  // Fills the window on a desktop (Shell fit mode); otherwise the rows keep a readable height and the page scrolls.
  const fit = useFitScreen();
  const [salesView, setSalesView] = useKeptView('sc2-sales-view', ['table', 'bars', 'pie'] as const, 'table');
  const [stockView, setStockView] = useKeptView('sc2-stock-view', ['table', 'chart'] as const, 'table');
  // Forecast vs budget always opens on its bars (user request); the table is one click away.
  const [fvbView, setFvbView] = useState('bars');

  const p = plan(d, data.window);
  const st = { ...stock(d), range: rowsOf<TotalSkuRow>(d.totalSku) };
  const sales = salesSummary(rowsOf<SalesSummaryRow>(d.sales));
  const salesCmp = salesSummary(rowsOf<SalesSummaryRow>(d.salesCmp));
  const split = salesTypeSplit(rowsOf<SalesTypeRow>(d.salesType));
  const growth = salesCmp.total > 0 ? ((sales.total - salesCmp.total) / salesCmp.total) * 100 : null;
  const bTag = periodTag(data.cmpWindow);
  const aTag = periodTag(data.window);
  const daysPct = p.days.pct;

  // The accuracy cards' ⤢: every day gone in a single-month window (days without sales count as 0).
  const dailyRows = rowsOf<DailyAccuracyRow>(d.daily);
  const daysOf = (key: 'amount_tp' | 'amount_efp') => {
    if (!p.single) return [];
    const byDay = new Map(dailyRows.map((r) => [r.day, num(r[key]) ?? 0]));
    const today = todayIso();
    const last = data.window.end < today ? data.window.end : today;
    const out: { day: string; sales: number }[] = [];
    for (let day = data.window.start; day <= last; day = addDays(day, 1)) out.push({ day, sales: byDay.get(day) ?? 0 });
    return out;
  };

  const sSales = status(d, 'sales', 'salesCmp');
  const sStock = status(d, 'cover', 'coverTotal', 'bench');
  // The stock closing date the cover days are worked out on (1.0: "Closing Date: 17th Nov'26").
  const closing = trust(d).closing;

  // ── KPI cards: sales, then inventory against its benchmark (user, 19 Nov 2026). The IBL and
  // TSCL achievement, needed per day and days gone are in the two accuracy cards below. ──
  const invTp = num(st.total?.inv_val ?? null) ?? 0;
  // Stock at benchmark: the weighted benchmark × the daily target, so inventory ÷ it = the coverage index.
  const dailyTarget = num(st.total?.daily_target ?? null);
  const invTarget = st.wBm != null && dailyTarget ? st.wBm * dailyTarget : null;
  const coverInk = st.coverage == null ? undefined : rag(st.coverage, 'coverage') === 'green' ? colors.good : colors.warn;
  const tiles: KpiTileProps[] = [
    {
      label: 'Sales',
      value: fmt(sales.total),
      help: helpFor('RV-01'),
      isLoading: sSales.isLoading,
      delta: COMPARE_ON ? { pct: growth, label: `vs ${fmt(salesCmp.total)} in ${bTag}` } : undefined,
      split: split.map((s) => ({ label: s.label.replace(/^Rd /, 'RD ').replace(/^Ibl /, 'IBL '), value: s.value, text: fmt(s.value), color: s.color })),
    },
    {
      label: 'Inventory',
      value: fmt(invTp),
      help: SUMMARY_HELP.inventory,
      isLoading: sStock.isLoading,
      caption: (
        <>
          {(num(st.total?.quantity ?? null) ?? 0).toLocaleString('en-US')} Units · At Cost{' '}
          <Text as="span" fontWeight={600} color={colors.darkText}>
            {st.fgCost == null ? '—' : fmt(st.fgCost)}
          </Text>
          {closing && <Text as="span" display="block">As Of {closingLabel(closing)}</Text>}
        </>
      ),
    },
    {
      label: 'Inventory target',
      value: invTarget == null ? '—' : fmt(invTarget),
      help: SUMMARY_HELP.inventoryTarget,
      isLoading: sStock.isLoading,
      caption:
        invTarget == null ? (
          'No benchmark set'
        ) : (
          <>
            <Text as="span" fontWeight={600} color={coverInk}>
              {invTp >= invTarget ? `${fmt(invTp - invTarget)} Over` : `${fmt(invTarget - invTp)} Under`}
            </Text>
          </>
        ),
    },
    {
      label: 'Cover days',
      value: st.totalCd == null ? '—' : fmt1(st.totalCd),
      valueSuffix: 'days',
      help: helpFor('IN-14'),
      isLoading: sStock.isLoading,
      caption: (
        <>
          Benchmark {st.wBm == null ? '—' : `${fmt1(st.wBm)} Days`} ·{' '}
          <Text as="span" fontWeight={600} color={coverInk}>
            {pct(st.coverage)} Of Benchmark
          </Text>
        </>
      ),
    },
  ];

  // The wall screen's three tiles: sales, inventory, and how much of the month has gone.
  // Sales splits the way Sales Pulse's screen does (one bar, then "RD 309.6M ·
  // IBL 115.5M"); Days gone is its bar alone (user, 7 Dec 2026); Inventory keeps its units to the right.
  const screenTiles: KpiTileProps[] = [
    {
      ...tiles[0],
      delta: undefined,
      split: tiles[0].split?.map((x) => ({ ...x, label: x.label.replace(/\s+to trade$/i, '') })),
      splitPlain: true,
    },
    {
      label: 'Inventory',
      value: fmt(invTp),
      help: SUMMARY_HELP.inventory,
      isLoading: sStock.isLoading,
      aside: (
        <Box textAlign="right" flexShrink={0}>
          <Text fontSize="22px" fontWeight={700} color={colors.darkText} lineHeight="1.15" fontVariantNumeric="tabular-nums">
            {(num(st.total?.quantity ?? null) ?? 0).toLocaleString('en-US')}
          </Text>
          <Text fontSize="13px" color={colors.mutedText}>
            Units In Stock
          </Text>
        </Box>
      ),
    },
    {
      label: 'Days gone',
      value: `${daysPct}%`,
      isLoading: false,
      // The Sales tile's bar under the value, with no line under it.
      progress: { pct: daysPct, color: colors.brand },
    },
  ];

  // ── Sales: by class (1.0 Sales Summary) with the IBL target to date per class ──
  const cells = categoryCells([rowsOf<CategoryAccuracyRow>(d.cat0)]);
  const targetOf = (cls: string) => {
    if (!p.single) return 0;
    const c = cells.find((x) => x.month === p.currentMonth && x.cls === cls);
    return c ? c.target * p.iblShare : 0;
  };
  const picked = useStore().filters.classification;
  const breakdown = withEveryClass(sales.rows, (r) => r.cls, (cls) => ({ cls, skus: 0, amount: 0, share: 0 }), picked)
    .sort((a, b) => byClass(a.cls, b.cls))
    .map((r) => ({
    name: clsName(r.cls),
    sale: r.amount,
    prior: salesCmp.rows.find((x) => x.cls === r.cls)?.amount ?? 0,
    target: targetOf(r.cls),
    count: r.skus,
  }));

  // ── Inventory: cover days vs benchmark and threshold per class ──
  const coverChart = [...st.cls]
    .sort((a, b) => byClass(a.cls, b.cls))
    .map((r) => ({ name: clsName(r.cls), cover: (basis === 'TP' ? r.cd : r.cdEfp) ?? 0, benchmark: r.bm ?? 0, threshold: r.th ?? 0, cls: r.cls }));

  // ── Accuracy: three months per class, and forecast vs budget ──
  const histIbl = classHistory([rowsOf<CategoryAccuracyRow>(d.cat1), rowsOf<CategoryAccuracyRow>(d.cat0)], data.window.end);
  const histBud = classHistory([rowsOf<CategoryAccuracyRow>(d.catY1), rowsOf<CategoryAccuracyRow>(d.catY0)], data.window.end);
  const fvb = withEveryClass(
    rowsOf<IblVsTsclRow>(d.ibl).map((r) => ({ cls: r.classification === 'Total' ? 'Total' : r.classification || 'Others', value: num(r.ibl_vs_tscl_pct) ?? 0, ibl: num(r.ibl_target) ?? 0, tscl: num(r.tscl_target) ?? 0 })),
    (r) => r.cls,
    (cls) => ({ cls, value: 0, ibl: 0, tscl: 0 }),
    picked,
  )
    .sort((a, b) => (a.cls === 'Total' ? -1 : b.cls === 'Total' ? 1 : byClass(a.cls, b.cls)))
    .map((r) => ({ ...r, name: r.cls === 'Total' ? 'All classes' : clsName(r.cls) }));
  const daysText = `${p.days.daysGone} Of ${p.days.totalDays} Days`;
  // Forecast vs budget as Sales Pulse rows: the IBL target as the "sales", the TSCL budget as its target.
  const fvbRows = fvb.filter((r) => r.cls !== 'Total').map((r) => ({ name: r.name, sale: r.ibl, prior: 0, target: r.tscl }));

  // The wall screen shows Target and Ach % only when some class has a target.
  const salesHasTarget = p.single && breakdown.some((r) => r.target > 0);

  const viewSwitch = (value: string, set: (v: string) => void, opts: [string, string][]) => (
    <Segmented size="xs" ariaLabel="View" value={value} onChange={(v) => set(String(v))} options={opts.map(([v, label]) => ({ value: v, label }))} />
  );

  return (
    // On a desktop window the tab fills the screen and does not scroll (as Sales Pulse 2.0);
    // a card too short for its content scrolls inside, and ⤢ opens it full size.
    <Flex direction="column" gap={3} h={fit ? '100%' : undefined} minH={0}>
      <Grid templateColumns={{ base: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: `repeat(${screen ? 3 : 4}, minmax(0, 1fr))` }} gap={3} w="100%" flexShrink={0} className="sp-stagger">
        {(screen ? screenTiles : tiles).map((t) => (
          <KpiTile key={t.label} {...t} />
        ))}
      </Grid>

      {/* Row 1, in 1.0's order: Sales, then Inventory, then Forecast vs Budget. As tall as its
          tables (header, Total and the five classes), so there is no empty space under them;
          the accuracy cards below take the rest of the screen. */}
      <Grid templateColumns={{ base: '1fr', lg: screen ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1.15fr) minmax(0, 1.1fr) minmax(0, .95fr)' }} gap={3} h={{ lg: '318px' }} flexShrink={0}>
        <ChartCard
          title="Sales Summary"
          help={helpFor('RV-13')}
          colSpan={1}
          isLoading={sSales.isLoading}
          variant={screen || salesView === 'table' ? 'table' : salesView === 'bars' ? 'rows' : 'bar'}
          headerRight={
            screen ? (
              salesHasTarget ? undefined : (
                <Text fontSize="13px" color={colors.mutedText} whiteSpace="nowrap">
                  No Sales Targets Set
                </Text>
              )
            ) : (
              viewSwitch(salesView, setSalesView, [['table', 'Table'], ['bars', 'Bars'], ['pie', 'Pie']])
            )
          }
        >
          {/* The same rows, three views, as Sales Pulse 2.0's Business breakdown (the wall screen: the table). */}
          {!screen && salesView === 'pie' ? (
            <SharePie rows={breakdown} fmt={fmt} onPick={(n) => openClass(clsOf(n))} />
          ) : !screen && salesView === 'bars' ? (
            <BreakdownBars rows={breakdown} fmt={fmt} showTarget={p.single} showPrior={COMPARE_ON} periods={{ a: aTag, b: bTag }} onPick={(n) => openClass(clsOf(n))} />
          ) : (
            <BreakdownTable
              rows={breakdown}
              timeGonePct={daysPct}
              showTarget={screen ? salesHasTarget : p.single}
              showGrowth={COMPARE_ON}
              fmt={fmt}
              countLabel="SKUs"
              nameLabel={screen ? 'Class' : undefined}
              shareBar={screen}
              barColor={(n) => clsColor(clsOf(n))}
              nameMark={(n) => <ClassMark label={n} />}
              saleLabel={aTag}
              priorLabel={COMPARE_ON ? bTag : undefined}
              onPick={(n) => openClass(clsOf(n))}
              maxHeight="100%"
            />
          )}
        </ChartCard>

        <ChartCard
          title={screen ? 'Benchmark & cover days · TP' : `Benchmark & cover days ${basis}`}
          help={helpFor('IN-14')}
          colSpan={1}
          isLoading={sStock.isLoading}
          variant={screen || stockView === 'table' ? 'table' : 'bar'}
          headerRight={
            screen ? undefined : (
            <Flex gap={2}>
              {viewSwitch(stockView, setStockView, [['table', 'Table'], ['chart', 'Chart']])}
              <Segmented size="xs" ariaLabel="Valuation" value={basis} onChange={(v) => setBasis(v as 'TP' | 'EFP')} options={[{ value: 'TP', label: 'TP' }, { value: 'EFP', label: 'EFP' }]} />
            </Flex>
            )
          }
        >
          {screen ? (
            <StockByClass d={st} basis="TP" onPick={openClass} screen />
          ) : stockView === 'chart' ? (
            <BarChart
              data={coverChart}
              xKey="name"
              bars={[
                { key: 'cover', label: 'Cover days', color: colors.current, cellColor: (e) => clsColor(String(e.cls)) },
                { key: 'benchmark', label: 'Benchmark', color: colors.borderStrong },
                { key: 'threshold', label: 'Threshold', color: colors.prior },
              ]}
              showLabels
              compact
              orientation="vertical"
              labelFormatter={(v) => `${fmt1(v)} d`}
              onBarClick={(n) => openClass(clsOf(n))}
              height="100%"
            />
          ) : (
            <StockByClass d={st} basis={basis} onPick={openClass} />
          )}
        </ChartCard>

        {!screen && (
        <ChartCard
          title="Forecast vs budget by class"
          help={helpFor('RV-11')}
          colSpan={1}
          isLoading={status(d, 'ibl').isLoading}
          variant={fvbView === 'table' ? 'table' : 'rows'}
          headerRight={viewSwitch(fvbView, setFvbView, [['bars', 'Bars'], ['table', 'Table']])}
        >
          {fvbView === 'table' ? (
            <BreakdownTable rows={fvbRows} timeGonePct={100} showTarget showGrowth={false} fmt={fmt} saleLabel="IBL Target" targetLabel="Budget" showShare={false} nameMark={(n) => <ClassMark label={n} />} onPick={(n) => detail.open({ kind: 'alignClass', cls: clsOf(n) })} maxHeight="100%" />
          ) : (
            <BreakdownBars rows={fvbRows} fmt={fmt} showTarget showPrior={false} targetLabel="Budget" periods={{ a: 'IBL Target', b: '' }} onPick={(n) => detail.open({ kind: 'alignClass', cls: clsOf(n) })} />
          )}
        </ChartCard>
        )}
      </Grid>

      {/* Row 2: the 1.0 accuracy cards, each with its donut against days gone. */}
      <Grid templateColumns={{ base: '1fr', lg: 'repeat(2, minmax(0, 1fr))' }} gap={3} flex={fit ? '1 1 0' : undefined} minH={fit ? 0 : '380px'}>
        <AccuracyCard
          title={screen ? 'Budget Accuracy · TSCL' : 'Budget Accuracy TSCL'}
          screen={screen}
          help={helpFor('RV-15')}
          noun="budget"
          monthPlan={p.B}
          planToDate={p.Btd}
          achieved={p.Se}
          monthPct={p.gaugeBud}
          toDatePct={p.attBud}
          projectedPct={p.single && p.includesToday ? projectedMonthEnd(p.Se, p.days.daysGone, p.days.totalDays, p.B) : null}
          required={p.runRateBud.required}
          current={p.runRateBud.current}
          daysPct={daysPct}
          daysText={daysText}
          history={histBud}
          loading={status(d, 'fay', 'catY0', 'catY1').isLoading}
          onPick={openClass}
          days={daysOf('amount_efp')}
          dailyLoading={status(d, 'daily').isLoading}
          basis="EFP"
        />
        <AccuracyCard
          title={screen ? 'Forecast Accuracy · IBL' : 'Forecast Accuracy IBL'}
          screen={screen}
          help={helpFor('RV-14')}
          noun="target"
          monthPlan={p.T}
          planToDate={p.Ttd}
          achieved={p.S}
          monthPct={p.gaugeIbl}
          toDatePct={p.attIbl}
          projectedPct={p.single && p.includesToday ? p.projected : null}
          required={p.runRate.required}
          current={p.runRate.current}
          daysPct={daysPct}
          daysText={daysText}
          history={histIbl}
          loading={status(d, 'fam', 'cat0', 'cat1').isLoading}
          onPick={openClass}
          days={daysOf('amount_tp')}
          dailyLoading={status(d, 'daily').isLoading}
          basis="TP"
        />
      </Grid>
    </Flex>
  );
}
