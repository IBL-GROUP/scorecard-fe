// The wall screen (?screen=1) of Supply Chain Pulse, as the user's design of
// 15 Dec 2026: three headline tiles (sales to target, service level, order
// fill), where the working capital sits, a class spotlight that turns every
// 10 seconds, service level by class and where we can do better. Built only
// from the dashboard's own components (KpiTile, ChartCard, ClassBadge;
// service by class is the one horizontal chart, as the design); every figure comes from the same derive functions as the Pulse
// and Summary tabs, so it matches them.

import { Box, Flex, Grid, Text } from '@chakra-ui/react';
import { Fragment, useEffect, useState } from 'react';
import { KpiTile } from '@/ui/kpi-card';
import { ChartCard } from '@/ui/chart-card';
import { ClassBadge } from '@/ui/class-badge';
import { colors, fmt1, formatCompact } from '@/constants/theme';
import { clsColor } from '@/constants/classColors';
import { helpFor, type HelpText } from '@/constants/help';
import { RATED_CLASSES, type CategoryAccuracyRow, type SalesSummaryRow } from '@/api/types';
import { rowsOf, type DashboardData } from '@/features/data';
import { fulfilment, plan, production, service, status, stock } from '@/features/derive';
import { categoryCells, materialsBelow, salesSummary } from '@/features/kpis';
import { kpiThresholds, rag, type Rag } from '@/features/kpiThresholds';
import { full, pct1 } from '@/features/format';
import { parse } from '@/features/period';
import { useDetail } from '@/features/detail';

const fmt = (n: number) => formatCompact(n);
const INK: Record<Rag, string> = { green: colors.good, amber: colors.warn, red: colors.bad };
const inkOf = (r: Rag | null) => (r ? INK[r] : colors.mutedText);
/** The spotlight moves to the next class every 10 seconds. */
const TURN_MS = 10_000;
/** "Full" delivery for a product: at least this share of its ordered quantity delivered. */
const IN_FULL_PCT = 90;
const monthName = (iso: string) => parse(iso).toLocaleDateString('en-GB', { month: 'long' });

const SPOT_HELP: HelpText = {
  what: 'One class at a time, every 10 seconds: its sales against target so far, its stock cover and its size.',
  source: 'Sales and IBL target to date by class, cover days at TP against the class benchmark (healthy = 80–120% of it), SKUs, share of sales and units in stock.',
};
const BETTER_HELP: HelpText = {
  what: 'The two gaps that cost the most: products not delivered in full, and stock held above what we need.',
  source: `Products with at least ${IN_FULL_PCT}% of their ordered quantity delivered, of all products ordered; total cover days against the weighted benchmark, and the stock value above benchmark at cost.`,
};
const BY_CLASS_HELP: HelpText = {
  what: 'Service level of each class across the network, with its best branch.',
  source: 'Per class: the average of its branch service levels (SKUs above threshold ÷ all SKUs × 100 in each branch), and its best branch, from the branch service data. Target line at the service level target.',
};

export function SupplyScreen({ data }: { data: DashboardData }) {
  const o = data.tabs.overview;
  const r = data.tabs.revenue;
  const p = plan(r, data.window);
  const sv = service(o);
  const f = fulfilment(o);
  const pr = production(o);
  const s = stock(o);
  const loading = {
    sales: status(r, 'fam', 'daysgone').isLoading,
    svc: status(o, 'aboveBelow', 'serviceAll').isLoading,
    fill: status(o, 'dispatch').isLoading,
    cover: status(o, 'cover', 'coverTotal', 'bench').isLoading,
    prod: status(o, 'wip', 'rpm').isLoading,
  };
  const T = kpiThresholds;

  return (
    // As Sales Pulse's screen: the right column runs from the top; the
    // headline tiles sit over the left column only (user, 15 Dec 2026).
    <Grid templateColumns="minmax(0, 1.55fr) minmax(0, 1fr)" gap={3} h="100%" minH={0}>
        <Flex direction="column" gap={3} minH={0} minW={0}>
          <Grid templateColumns="repeat(2, minmax(0, 1fr))" gap={3} flexShrink={0} className="sp-stagger">
            <KpiTile
              label={`Sales · ${monthName(data.window.end)} So Far`}
              value={pct1(p.attIbl)}
              valueSuffix="Of Target To Date"
              help={helpFor('EX-01')}
              isLoading={loading.sales}
              progress={{ pct: p.attIbl ?? 0, color: colors.brand }}
            />
            <KpiTile
              label="Service Level"
              value={pct1(sv.level)}
              valueSuffix={`Target ${T.serviceLevel.green}%`}
              help={helpFor('EX-05')}
              isLoading={loading.svc}
              progress={{ pct: sv.level ?? 0, color: inkOf(rag(sv.level, 'serviceLevel')), target: T.serviceLevel.green }}
            />
          </Grid>
          <WorkingCapital fg={s.fgCost ?? 0} wip={pr.w.value} rmpm={pr.r.total} loading={loading.cover || loading.prod} />
          <Box flex="1 1 0" minH={0} display="grid" gridTemplateRows="minmax(0, 1fr)" gridTemplateColumns="minmax(0, 1fr)">
            <ClassSpotlight data={data} />
          </Box>
          <KpiTile
            label="Order Fill"
            value={pct1(f.pct)}
            valueSuffix={`Target ${T.fillRate.green}%`}
            help={helpFor('EX-06')}
            isLoading={loading.fill}
            progress={{ pct: f.pct ?? 0, color: inkOf(rag(f.pct, 'fillRate')), target: T.fillRate.green }}
          />
        </Flex>
        <Flex direction="column" gap={3} minH={0} minW={0}>
          <Box flex="1 1 0" minH="260px" display="grid" gridTemplateRows="minmax(0, 1fr)" gridTemplateColumns="minmax(0, 1fr)">
            <ServiceByClass data={data} loading={loading.svc} />
          </Box>
          <DoBetter inFull={materialsBelow(f.rows, IN_FULL_PCT)} cover={s.totalCd} target={s.wBm} excess={s.excess.value} loading={loading.fill || loading.cover} />
        </Flex>
    </Grid>
  );
}

/**
 * Where the working capital sits, as the user's design: one thick bar split
 * into finished goods, in production and raw & pack material (each share
 * inside its part), then each amount in a KpiTile, all in a ChartCard.
 */
function WorkingCapital({ fg, wip, rmpm, loading }: { fg: number; wip: number; rmpm: number; loading: boolean }) {
  const total = fg + wip + rmpm;
  const parts = [
    { key: 'fg', label: 'Finished Goods', value: fg, color: colors.brand },
    { key: 'wip', label: 'In Production', value: wip, color: colors.good },
    { key: 'rmpm', label: 'Raw & Pack Material', value: rmpm, color: clsColor('C') },
  ];
  const share = (n: number) => (total > 0 ? (n / total) * 100 : 0);
  return (
    <ChartCard
      title="Where Our Working Capital Sits"
      help={helpFor('EX-07')}
      isLoading={loading}
      variant="rows"
      headerRight={
        <Text fontSize="13px" color={colors.mutedText} whiteSpace="nowrap">
          Total{' '}
          <Text as="span" fontWeight={700} color={colors.darkText} fontVariantNumeric="tabular-nums">
            {fmt(total)}
          </Text>
        </Text>
      }
    >
      <Flex h="64px" gap="3px" flexShrink={0}>
        {parts.map((x) => {
          const w = share(x.value);
          if (w <= 0) return null;
          // Every part draws its share and name the same size and place; each is
          // wide enough for its name (a longer one is cut with …).
          return (
            <Flex
              key={x.key}
              flex={`${w} 1 0`}
              minW="132px"
              bg={x.color}
              color="white"
              borderRadius="4px"
              direction="column"
              justify="center"
              px={4}
              title={`${x.label}: ${fmt(x.value)}`}
            >
              <Text fontSize="24px" fontWeight={700} lineHeight="1.1" fontVariantNumeric="tabular-nums">
                {Math.round(w)}%
              </Text>
              <Text fontSize="11px" opacity={0.9} truncate maxW="100%">
                {x.label}
              </Text>
            </Flex>
          );
        })}
      </Flex>
      <Grid templateColumns="repeat(3, minmax(0, 1fr))" gap={3} mt={3} flexShrink={0}>
        {parts.map((x) => (
          <KpiTile key={x.key} label={x.label} value={fmt(x.value)} valueSize="20px" />
        ))}
      </Grid>
    </ChartCard>
  );
}

/** One class at a time (A, B, C, N), turning every 10 seconds; its badge in the title opens the class. */
function ClassSpotlight({ data }: { data: DashboardData }) {
  const r = data.tabs.revenue;
  const detail = useDetail();
  const [at, setAt] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setAt((i) => (i + 1) % RATED_CLASSES.length), TURN_MS);
    return () => clearInterval(id);
  }, []);
  const cls = RATED_CLASSES[at];

  const p = plan(r, data.window);
  const row = salesSummary(rowsOf<SalesSummaryRow>(r.sales)).rows.find((x) => x.cls === cls);
  const cell = categoryCells([rowsOf<CategoryAccuracyRow>(r.cat0)]).find((x) => x.month === p.currentMonth && x.cls === cls);
  const target = p.single && cell ? cell.target * p.iblShare : 0;
  const amount = row?.amount ?? 0;
  const att = target > 0 ? (amount / target) * 100 : null;
  const st = stock(r).cls.find((x) => x.cls === cls);
  const cd = st?.cd ?? null;
  const bm = st?.bm ?? null;
  // The cover bar runs to 4 × benchmark (or past the cover), the tick at the benchmark.
  const coverMax = bm ? Math.max(bm * 4, (cd ?? 0) * 1.1) : Math.max(cd ?? 0, 1);
  const coverRag = cd != null && bm ? rag((cd / bm) * 100, 'coverage') : null;
  const loading = status(r, 'sales', 'cat0', 'cover', 'bench').isLoading;

  return (
    <ChartCard
      title={`Class ${cls} Spotlight`}
      help={SPOT_HELP}
      isLoading={loading}
      variant="rows"
      titleNode={
        <Flex as="span" display="inline-flex" align="center" gap="6px">
          Class
          <Box as="button" onClick={() => detail.open({ kind: 'class', cls })} title={`Open Class ${cls}`} cursor="pointer" display="inline-flex">
            <ClassBadge cls={cls} />
          </Box>
          Spotlight
        </Flex>
      }
    >
      <Flex key={cls} direction="column" gap={3} h="100%" minH={0} justify="space-between" className="sp-fade">
        <Grid templateColumns="repeat(2, minmax(0, 1fr))" gap={3}>
          <KpiTile
            label={`${monthName(data.window.end)} To Date`}
            value={pct1(att)}
            valueSuffix="Of Target"
            caption={
              <Text as="span" color={inkOf(rag(att, 'attainment'))} fontWeight={600}>
                {fmt(amount)} Of {target > 0 ? fmt(target) : '—'}
              </Text>
            }
            progress={{ pct: att ?? 0, color: clsColor(cls), target: 100, targetTitle: 'Target 100%', ticks: [{ at: 0, label: '0' }, { at: 50, label: '50%' }, { at: 100, label: '100%', strong: true }] }}
          />
          <KpiTile
            label="Stock Cover"
            value={cd == null ? '—' : fmt1(cd)}
            valueSuffix="Days"
            caption={
              bm == null ? (
                'No Benchmark Set'
              ) : (
                <Text as="span" color={inkOf(coverRag)} fontWeight={600}>
                  Healthy {Math.round(bm * 0.8)}–{Math.round(bm * 1.2)} Days
                </Text>
              )
            }
            progress={{
              pct: cd == null ? 0 : (cd / coverMax) * 100,
              color: clsColor('N'),
              target: bm ? (bm / coverMax) * 100 : undefined,
              targetTitle: bm ? `Benchmark ${Math.round(bm)} days` : undefined,
              band: bm ? [((bm * 0.8) / coverMax) * 100, ((bm * 1.2) / coverMax) * 100] : undefined,
              ticks: bm ? [0, 1, 2, 3, 4].map((k) => ({ at: ((k * bm) / coverMax) * 100, label: k ? `${Math.round(k * bm)} d` : '0', strong: k === 1 })) : undefined,
            }}
          />
        </Grid>
        <Grid templateColumns="repeat(3, minmax(0, 1fr))" gap={3}>
          <KpiTile label="Products" value={full(row?.skus ?? 0)} />
          <KpiTile label="Share Of Sales" value={pct1(row?.share ?? null)} />
          <KpiTile label="Units In Stock" value={st ? fmt(st.qty) : '—'} />
        </Grid>
      </Flex>
    </ChartCard>
  );
}

/**
 * Service level per class across the network against the target, as
 * horizontal bars (the user's design; the one horizontal chart on the screen,
 * 15 Dec 2026): badge, class and its best branch, then the bar in the class
 * colour with its % and a tick at the target. A class opens its sheet.
 */
function ServiceByClass({ data, loading }: { data: DashboardData; loading: boolean }) {
  const o = data.tabs.overview;
  const detail = useDetail();
  const target = kpiThresholds.serviceLevel.green;
  const matrix = service(o).matrix;
  const rows = RATED_CLASSES.map((cls, i) => {
    // The class's service level = the average of its branch figures, from the
    // same branch data as its best branch (the national pooled figure from
    // /above-below-threshold can read 100% while every branch is lower).
    const cells = matrix.map((m) => m.cells[i]).filter((v): v is number => v != null);
    const level = cells.length ? cells.reduce((a, v) => a + v, 0) / cells.length : null;
    const best = matrix.reduce<{ branch: string; v: number } | null>((b, m) => (m.cells[i] != null && (!b || (m.cells[i] as number) > b.v) ? { branch: m.branch, v: m.cells[i] as number } : b), null);
    return { cls, level, best };
  });
  return (
    <ChartCard
      title="Service Level"
      help={BY_CLASS_HELP}
      isLoading={loading}
      variant="rows"
      headerRight={
        <Flex align="center" gap="5px" fontSize="12px" color={colors.mutedText} whiteSpace="nowrap">
          <Box w="2px" h="12px" bg={colors.darkText} borderRadius="1px" />
          Target {target}%
        </Flex>
      }
    >
      {/* One grid, so every class's bar, figure and best branch sit on the same line. */}
      <Grid templateColumns="28px minmax(0, 1fr) 64px 170px" templateRows={`auto repeat(${rows.length}, 1fr)`} columnGap={3} alignItems="center" h="100%" minH={0} overflowY="auto">
        <Text gridColumn="1 / 4" fontSize="13px" fontWeight={700} color={colors.darkText} pb={1}>
          By Class
        </Text>
        <Text fontSize="13px" fontWeight={700} color={colors.darkText} pb={1} pl={4} borderLeft="1px solid" borderColor={colors.border}>
          Best Branch
        </Text>
        {rows.map((x) => (
          <Fragment key={x.cls}>
            <Box as="button" cursor="pointer" onClick={() => detail.open({ kind: 'class', cls: x.cls })} title={`Open Class ${x.cls}`} display="flex">
              <ClassBadge cls={x.cls} />
            </Box>
            <Box position="relative" h="10px">
              <Box position="absolute" inset={0} borderRadius="5px" bg={colors.sunkBg} />
              <Box position="absolute" top={0} bottom={0} left={0} w={`${Math.max(0, Math.min(100, x.level ?? 0))}%`} borderRadius="5px" bg={clsColor(x.cls)} transition="width .6s ease" />
              <Box position="absolute" top="-5px" bottom="-5px" left={`${target}%`} w="2px" ml="-1px" bg={colors.darkText} borderRadius="1px" title={`Target ${target}%`} />
            </Box>
            <Text fontSize="14px" fontWeight={700} color={inkOf(rag(x.level, 'serviceLevel'))} textAlign="right" fontVariantNumeric="tabular-nums">
              {pct1(x.level)}
            </Text>
            <Flex align="center" justify="space-between" gap={2} h="100%" pl={4} borderLeft="1px solid" borderColor={colors.border} minW={0}>
              <Text fontSize="14px" fontWeight={600} color={colors.darkText} truncate title={x.best?.branch}>
                {x.best?.branch ?? 'No Data'}
              </Text>
              {x.best && (
                <Text fontSize="14px" fontWeight={700} color={colors.good} flexShrink={0} fontVariantNumeric="tabular-nums">
                  {pct1(x.best.v)}
                </Text>
              )}
            </Flex>
          </Fragment>
        ))}
      </Grid>
    </ChartCard>
  );
}

/** The two gaps that cost the most, as KPI tiles with their target ticks. */
function DoBetter({ inFull, cover, target, excess, loading }: { inFull: { below: number; total: number }; cover: number | null; target: number | null; excess: number; loading: boolean }) {
  const delivered = inFull.total - inFull.below;
  const inFullPct = inFull.total > 0 ? (delivered / inFull.total) * 100 : null;
  // Scale ends on a whole multiple of the target (e.g. 0 · 30 d · 90 d), never an odd number.
  const coverMax = target ? Math.ceil(Math.max(target * 2, (cover ?? 0) * 1.25) / target) * target : Math.max((cover ?? 0) * 1.25, 1);
  const coverRag = cover != null && target ? rag((cover / target) * 100, 'coverage') : null;
  const inFullInk = inFullPct == null ? colors.mutedText : inFullPct >= 95 ? colors.good : inFullPct >= 80 ? colors.warn : colors.bad;
  return (
    <ChartCard
      title="Where We Can Do Better"
      help={BETTER_HELP}
      isLoading={loading}
      variant="rows"
    >
      <Flex direction="column" gap={3}>
        <KpiTile
          label="Products Delivered In Full"
          value={pct1(inFullPct)}
          progress={{ pct: inFullPct ?? 0, color: inFullInk, target: 100, targetTitle: 'Target 100%', ticks: [{ at: 0, label: '0' }, { at: 50, label: '50%' }, { at: 100, label: '100%', strong: true }] }}
        />
        <KpiTile
          label="Stock Cover"
          value={cover == null ? '—' : `${Math.round(cover)} Days`}
          valueSuffix={target == null ? 'No Benchmark' : `Target ${Math.round(target)} Days`}
          caption={excess > 0 ? `${fmt(excess)} Of Stock Above What We Need` : 'No Stock Above Benchmark'}
          progress={{
            pct: cover == null ? 0 : (cover / coverMax) * 100,
            color: inkOf(coverRag),
            target: target == null ? undefined : (target / coverMax) * 100,
            targetTitle: target == null ? undefined : `Target ${Math.round(target)} days`,
            ticks: target == null ? undefined : [{ at: 0, label: '0' }, { at: (target / coverMax) * 100, label: `${Math.round(target)} d`, strong: true }, { at: 100, label: `${Math.round(coverMax)} d` }],
          }}
        />
      </Flex>
    </ChartCard>
  );
}
