// Plant View: every plant's production and material figures side by side, opened from a
// button beside the period picker. It sits on its own panel over the page, so the tabs
// underneath stay as they are. The figures come from the same WIP and RMPM rows the
// Fulfilment tab shows (same queries, so no extra request when they are already loaded);
// order fill rate and budget have no plant in the data and are not shown here.

import { Box, Flex, Grid, Skeleton, Text } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { FiGrid, FiList, FiX } from 'react-icons/fi';
import { colors } from '@/constants/theme';
import type { RpmRow, WipRow } from '@/api/types';
import { fetchRows, isSourcePending } from '@/features/data';
import { useStore } from '@/features/store';
import { useDetail } from '@/features/detail';
import { rangeLabel } from '@/features/period';
import * as K from '@/features/kpis';
import { rag, type Rag } from '@/features/kpiThresholds';
import { DASH, full, money, pct1 } from '@/features/format';
import { ragCell } from '@/components/rag/Rag';
import { InfoTip } from '@/ui/overlay';
import type { HelpText } from '@/constants/help';

const TIP: Record<string, HelpText> = {
  cash: { what: 'Cash tied up at the plant: work in progress plus raw and packing material.', source: 'WIP value + RMPM total cost of the plant.' },
  wip: { what: 'Cash tied up in production orders at the plant.', source: 'Sum of WIP value of the plant’s orders. Uses the dates only.' },
  open: { what: 'Production orders not fully received yet.', source: 'Orders whose good received quantity is below the item quantity.' },
  completion: { what: 'How much of the ordered production has been received. Target 90%.', source: 'Good received quantity ÷ item quantity, for the plant’s orders.' },
  rmpm: { what: 'Raw and packing material held at the plant, at cost.', source: 'Sum of RMPM total value of the plant. Uses the dates only.' },
  onHold: { what: 'Share of the plant’s material that cannot be used now. Target 5% or less.', source: '(Blocked + quality inspection + restricted + returns) ÷ total cost.' },
  wipPair: { what: 'Value: cash tied up in the plant’s production orders. Open Orders: orders not fully received yet.', source: 'Value: sum of WIP value. Open Orders: orders whose good received quantity is below the item quantity. Uses the dates only.' },
  rmpmPair: { what: 'Cost: raw and packing material held at the plant. On Hold: the part of it that cannot be used now.', source: 'Cost: sum of RMPM total value. On Hold: blocked + quality inspection + restricted + returns value. Uses the dates only.' },
  held: { what: 'Material at the plant that cannot be used now, at cost.', source: 'Blocked + quality inspection + restricted + returns value.' },
};

interface PlantRow {
  code: string;
  name: string;
  /** The name each source uses, for its drill sheet (the sheets filter by it). */
  wipName: string | null;
  rpmName: string | null;
  wip: number | null;
  open: number | null;
  completion: number | null;
  rmpm: number | null;
  held: number | null;
  onHold: number | null;
  cash: number;
}

function byPlant(wip: WipRow[], rpm: RpmRow[]): PlantRow[] {
  const codes = [...new Set([...wip.map((r) => String(r.plant)), ...rpm.map((r) => String(r.plant))])];
  return codes
    .map((code) => {
      const w = wip.filter((r) => String(r.plant) === code);
      const m = rpm.filter((r) => String(r.plant) === code);
      const ws = w.length ? K.wipSummary(w) : null;
      const ms = m.length ? K.rmpmSummary(m) : null;
      const wipName = w[0]?.plnt_desc ?? null;
      const rpmName = m[0]?.plantname ?? null;
      return {
        code,
        name: (wipName || rpmName || code).trim(),
        wipName,
        rpmName,
        wip: ws?.value ?? null,
        open: ws?.openOrders ?? null,
        completion: ws?.completion ?? null,
        rmpm: ms?.total ?? null,
        held: ms?.held ?? null,
        onHold: ms?.onHoldPct ?? null,
        cash: (ws?.value ?? 0) + (ms?.total ?? 0),
      };
    })
    .sort((a, b) => b.cash - a.cash);
}

/** The same query (key and params) the tabs run for /wip and /rpm, so the cache is shared. */
function usePlantData(open: boolean) {
  const st = useStore();
  const params = { startDate: st.window.start, endDate: st.window.end };
  const opts = (path: string) => ({
    queryKey: ['api', path, params] as const,
    queryFn: () => fetchRows(path, params),
    enabled: open,
    staleTime: 5 * 60_000,
    retry: (n: number, e: unknown) => !isSourcePending(e) && n < 1,
  });
  const wip = useQuery(opts('/wip'));
  const rpm = useQuery(opts('/rpm'));
  return {
    wip: (wip.data as WipRow[] | undefined) ?? [],
    rpm: (rpm.data as RpmRow[] | undefined) ?? [],
    loading: wip.isPending || wip.isFetching || rpm.isPending || rpm.isFetching,
    error: (wip.isError && !isSourcePending(wip.error)) || (rpm.isError && !isSourcePending(rpm.error)),
  };
}

// Open or not, shared by the button (control panel) and the Fulfilment page, which shows the
// Plant View in place of its three tables while it is open.
let plantOpen = false;
const listeners = new Set<() => void>();
export function setPlantViewOpen(v: boolean) {
  if (plantOpen === v) return;
  plantOpen = v;
  listeners.forEach((l) => l());
}
export function usePlantViewOpen() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => plantOpen,
  );
}

/** The button beside the period picker (Fulfilment tab); hidden for users without the WIP / RMPM section. */
export function PlantViewButton() {
  const st = useStore();
  const open = usePlantViewOpen();
  if (!st.can('DISPATCH_WIP')) return null;
  return (
    <Box
      as="button"
      display="inline-flex"
      alignItems="center"
      gap="6px"
      h="34px"
      px="12px"
      flexShrink={0}
      borderRadius="4px"
      border="1px solid"
      borderColor={colors.brand}
      bg={open ? colors.brand : colors.cardBg}
      color={open ? colors.onBrand : colors.brand}
      fontSize="13px"
      fontWeight={600}
      cursor="pointer"
      _hover={{ bg: open ? colors.brandHover : colors.brandSoft }}
      style={{ transition: 'background-color 150ms ease, color 150ms ease' }}
      aria-pressed={open}
      onClick={() => setPlantViewOpen(!open)}
      title={open ? 'Back to the Dispatch, WIP and RMPM tables' : 'Every plant’s WIP and material side by side'}
    >
      <FiGrid size={14} /> Plant View
    </Box>
  );
}

type PlantViewMode = 'cards' | 'table';
const VIEW_KEY = 'supplyChainPulse.plantView';
function readView(): PlantViewMode {
  try {
    return localStorage.getItem(VIEW_KEY) === 'table' ? 'table' : 'cards';
  } catch {
    return 'cards';
  }
}

// Motion: 150–300ms, transform and opacity only; nothing moves with reduced motion.
const PV_CSS = `
@keyframes pvUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
@keyframes pvIn{from{opacity:0;transform:translateY(8px) scale(.97)}to{opacity:1;transform:none}}
.pv-view{animation:pvUp 260ms cubic-bezier(.2,.7,.2,1) both}
.pv-item{animation:pvIn 300ms cubic-bezier(.2,.7,.2,1) both}
tr.pv-item{animation-name:pvUp}
.pv-card{transition:transform 150ms ease,box-shadow 150ms ease,border-color 150ms ease}
.pv-card:hover{transform:translateY(-3px);box-shadow:0 10px 24px rgba(22,22,49,.14);border-color:${colors.brand}}
@keyframes pvArc{from{stroke-dasharray:0 var(--pv-c)}}
.pv-arc{animation:pvArc 900ms cubic-bezier(.2,.7,.2,1) 250ms both}
.pv-ring{width:84px;height:84px}
@media (max-height: 960px){.pv-ring{width:64px;height:64px}.pv-ring p{font-size:13px!important}}
.pv-half{transition:background-color 150ms ease}
.pv-half:hover,.pv-half:focus-visible{background-color:color-mix(in srgb, var(--pv-tint) 12%, transparent)!important;outline:none}
.pv-thumb{transition:transform 200ms cubic-bezier(.2,.7,.2,1)}
@media (prefers-reduced-motion: reduce){.pv-view,.pv-item,.pv-arc{animation:none}.pv-card,.pv-thumb{transition:none}.pv-card:hover{transform:none}}
`;

/** Cards or Table: two buttons with a highlight that slides to the chosen one. */
function ViewSwitch({ value, onChange }: { value: PlantViewMode; onChange: (v: PlantViewMode) => void }) {
  const opts: { v: PlantViewMode; label: string; Icon: typeof FiGrid }[] = [
    { v: 'cards', label: 'Cards', Icon: FiGrid },
    { v: 'table', label: 'Table', Icon: FiList },
  ];
  const at = opts.findIndex((o) => o.v === value);
  return (
    <Flex role="radiogroup" aria-label="Plant View layout" position="relative" p="3px" bg={colors.sunkBg} border="1px solid" borderColor={colors.border} borderRadius="8px">
      <Box className="pv-thumb" position="absolute" top="3px" bottom="3px" left="3px" w="calc((100% - 6px) / 2)" bg={colors.brand} borderRadius="6px" boxShadow="0 2px 6px rgba(35,58,135,.35)" style={{ transform: `translateX(${at * 100}%)` }} />
      {opts.map((o) => {
        const on = o.v === value;
        return (
          <Box
            key={o.v}
            as="button"
            role="radio"
            aria-checked={on}
            position="relative"
            zIndex={1}
            display="inline-flex"
            alignItems="center"
            justifyContent="center"
            gap="6px"
            w="92px"
            h="28px"
            fontSize="13px"
            fontWeight={600}
            color={on ? colors.onBrand : colors.bodyText}
            cursor={on ? 'default' : 'pointer'}
            style={{ transition: 'color 200ms ease' }}
            onClick={() => onChange(o.v)}
            title={`Show the plants as ${o.label.toLowerCase()}`}
          >
            <o.Icon size={14} /> {o.label}
          </Box>
        );
      })}
    </Flex>
  );
}

/** The Plant View, in the place of the Fulfilment tab's three tables. */
export function PlantViewSection() {
  const onClose = useCallback(() => setPlantViewOpen(false), []);
  const st = useStore();
  const detail = useDetail();
  const { wip, rpm, loading, error } = usePlantData(true);
  const plants = useMemo(() => byPlant(wip, rpm), [wip, rpm]);
  const total = useMemo(() => {
    const ws = K.wipSummary(wip);
    const ms = K.rmpmSummary(rpm);
    return { wip: ws.value, open: ws.openOrders, completion: ws.completion, rmpm: ms.total, held: ms.held, onHold: ms.onHoldPct, cash: ws.value + ms.total };
  }, [wip, rpm]);

  // Esc closes the panel only when no drill sheet is open (the sheets take Esc first).
  const sheetsOpen = detail.keys.length > 0;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !sheetsOpen && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, sheetsOpen]);

  const [view, setView] = useState<PlantViewMode>(readView);
  useEffect(() => {
    try {
      localStorage.setItem(VIEW_KEY, view);
    } catch {
      /* private mode: the choice just isn't remembered */
    }
  }, [view]);

  const openWip = (p: PlantRow) => p.wipName && detail.open({ kind: 'wipPlant', plant: p.wipName });
  const openRpm = (p: PlantRow) => p.rpmName && detail.open({ kind: 'rmpmPlant', plant: p.rpmName });

  return (
    <Flex className="pv-view" as="section" aria-label="Plant View" direction="column" flex={1} minH={0} bg={colors.cardBg} border="1px solid" borderColor={colors.border} borderRadius="6px" overflow="hidden">
      <style>{PV_CSS}</style>
      <Flex align="center" gap={3} px={4} py="10px" borderBottom="1px solid" borderColor={colors.border} flexShrink={0} wrap="wrap">
        <FiGrid size={17} color={colors.brand} />
        <Text fontSize="16px" fontWeight={700} color={colors.brand}>
          Plant View
        </Text>
        <Text fontSize="14px" fontWeight={600} color={colors.mutedText}>
          {rangeLabel(st.window)} · {loading ? 'Loading…' : `${plants.length} Plants`}
        </Text>
        <Text fontSize="12px" color={colors.mutedText} display={{ base: 'none', xl: 'block' }}>
          · Order fill rate and budget are not split by plant, so they are not shown here.
        </Text>
        <Box flex={1} />
        <ViewSwitch value={view} onChange={setView} />
        <Box as="button" aria-label="Back to the tables" title="Back to the Dispatch, WIP and RMPM tables" onClick={onClose} p={1} borderRadius="4px" color={colors.mutedText} cursor="pointer" _hover={{ bg: colors.hoverBg, color: colors.darkText }}>
          <FiX size={20} />
        </Box>
      </Flex>

      <Flex flex={1} direction="column" minH={0} overflowY={{ base: 'auto', xl: 'hidden' }} px={4} py={3} bg={colors.pageBg}>
        {error ? (
          <Text color={colors.bad} fontSize="14px">
            The plant figures could not be loaded. Try again in a moment.
          </Text>
        ) : loading ? (
          <>
            <Grid templateColumns="repeat(auto-fill, minmax(250px, 1fr))" gap={3} mb={4}>
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} h="220px" borderRadius="6px" />
              ))}
            </Grid>
            <Skeleton h="260px" borderRadius="6px" />
          </>
        ) : !plants.length ? (
          <Text color={colors.mutedText} fontSize="14px">
            No WIP or material at any plant for {rangeLabel(st.window)}.
          </Text>
        ) : (
          // key={view}: switching remounts the view, so it plays its entrance (fade up, cards and rows one after another).
          <Flex key={view} className="pv-view" direction="column" flex={1} minH={0}>
            {view === 'cards' ? (
              // Balanced rows (8 plants = 4 + 4, 7 = 4 + 3, 5 = 3 + 2) that share the window's height on a wide screen.
              <Grid
                flex={1}
                gap={3}
                minH={0}
                templateColumns={{ base: '1fr', md: 'repeat(2, minmax(0, 1fr))', xl: `repeat(${cardCols(plants.length)}, minmax(0, 1fr))` }}
                templateRows={{ xl: `repeat(${Math.ceil(plants.length / cardCols(plants.length))}, minmax(0, 1fr))` }}
              >
                {plants.map((p, i) => (
                  <Box key={p.code} className="pv-item" style={{ animationDelay: `${Math.min(i, 12) * 45}ms` }} display="flex" minW={0}>
                    <PlantCard p={p} share={total.cash ? (p.cash / total.cash) * 100 : null} onWip={() => openWip(p)} onRpm={() => openRpm(p)} />
                  </Box>
                ))}
              </Grid>
            ) : (
              <PlantTable plants={plants} total={total} onWip={openWip} onRpm={openRpm} />
            )}
          </Flex>
        )}
      </Flex>
    </Flex>
  );
}

/** Columns for n cards, so the rows come out even (never one card alone on a row). */
function cardCols(n: number): number {
  if (n <= 4) return Math.max(n, 1);
  if (n <= 6) return 3;
  if (n <= 8) return 4;
  return 5;
}

const shareText = (v: number | null) => (v == null ? null : v > 0 && v < 0.1 ? '<0.1%' : pct1(v));

/**
 * A ring for a percentage with its target as a tick: the arc is the value, coloured by its band.
 * lowerIsBetter: on hold, where the target is a ceiling.
 */
const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * A number that counts up to its value (ease-out, about 0.9s) and is formatted at every frame
 * with the page's own formatter, so it keeps the font's natural spacing.
 */
function CountUp({ value, format, delay = 0 }: { value: number | null; format: (n: number) => string; delay?: number }) {
  const [n, setN] = useState(() => (value == null || reduceMotion() ? value : 0));
  useEffect(() => {
    if (value == null || reduceMotion()) {
      setN(value);
      return;
    }
    const from = 0;
    const dur = 900;
    let raf = 0;
    let start = 0;
    const step = (t: number) => {
      if (!start) start = t;
      const k = Math.min(1, Math.max(0, (t - start - delay) / dur));
      const e = 1 - Math.pow(1 - k, 3);
      setN(from + (value - from) * e);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, delay]);
  if (n == null) return <>{DASH}</>;
  // Every frame uses the final figure's unit and decimals ("2,547.6M" counts 0.0M → 2,547.6M, never
  // through exact numbers); the last frame is the formatter's own text, so it matches the table.
  const final = value == null ? DASH : format(value);
  const fm = /^([\d,]*)(?:\.(\d+))?([A-Za-z%]*)$/.exec(final);
  const scale = fm?.[3] === 'M' ? 1e6 : 1;
  const dec = fm?.[2]?.length ?? 0;
  const text = n === value || !fm ? final : (n / scale).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + fm[3];
  // The unit (M, %) is part of the figure, in the same size and weight, as on every other card.
  return <span aria-label={final}>{text}</span>;
}

function Ring({ value, target, band, label }: { value: number | null; target: number; band: Rag | null; label: string }) {
  const S = 92; // viewBox units; the drawn size comes from .pv-ring (smaller on short windows)
  const c = S / 2;
  const R = c - 8;
  const C = 2 * Math.PI * R;
  const v = value == null ? 0 : Math.max(0, Math.min(100, value));
  const tick = (target / 100) * 2 * Math.PI - Math.PI / 2;
  const color = band ? ragCell(band).color : colors.mutedText;
  return (
    <Flex direction="column" align="center" gap="6px" flexShrink={0}>
      <Box className="pv-ring" position="relative">
        <svg width="100%" height="100%" viewBox={`0 0 ${S} ${S}`} role="img" aria-label={`${label} ${pct1(value)}, target ${target}%`}>
          <circle cx={c} cy={c} r={R} fill="none" stroke={colors.border} strokeWidth="9" />
          <circle
            className="pv-arc"
            cx={c}
            cy={c}
            r={R}
            fill="none"
            stroke={color}
            strokeWidth="9"
            strokeLinecap={v > 0 ? 'round' : 'butt'}
            strokeDasharray={`${(v / 100) * C} ${C}`}
            transform={`rotate(-90 ${c} ${c})`}
            style={{ '--pv-c': C } as React.CSSProperties}
          />
          <line x1={c + Math.cos(tick) * (R - 8)} y1={c + Math.sin(tick) * (R - 8)} x2={c + Math.cos(tick) * (R + 8)} y2={c + Math.sin(tick) * (R + 8)} stroke={colors.target} strokeWidth="3" strokeLinecap="round" />
        </svg>
        <Flex position="absolute" inset={0} align="center" justify="center">
          <Text fontSize="16px" fontWeight={700} color={color} fontVariantNumeric="tabular-nums">
            <CountUp value={value} format={pct1} delay={250} />
          </Text>
        </Flex>
      </Box>
      {/* The grey box of the dashboard's small figures (Days Gone · Budget To Date). */}
      <Box textAlign="center" bg={colors.pageBg} borderRadius="4px" px={3} py="4px">
        <Text fontSize="11px" fontWeight={700} letterSpacing=".05em" textTransform="uppercase" color={colors.mutedText} whiteSpace="nowrap">
          {label}
        </Text>
        <Text fontSize="13px" fontWeight={700} color={colors.darkText} fontVariantNumeric="tabular-nums" whiteSpace="nowrap">
          Target {label === 'On Hold' ? `${target}% Or Less` : `${target}%`}
        </Text>
      </Box>
    </Flex>
  );
}

function Figure({ value, format, label }: { value: number | null; format: (n: number) => string; label: string }) {
  return (
    <Box minW={0} textAlign="center" px={1} py="6px">
      <Text fontSize="11px" fontWeight={700} letterSpacing=".04em" textTransform="uppercase" color={colors.mutedText} lineHeight="1.3" whiteSpace="nowrap">
        {label}
      </Text>
      <Text mt="2px" fontSize="20px" fontWeight={700} color={colors.darkText} fontVariantNumeric="tabular-nums" lineHeight="1.2" whiteSpace="nowrap">
        <CountUp value={value} format={format} delay={120} />
      </Text>
    </Box>
  );
}

/** The white box of a half: its title (WIP or RMPM), then its two figures side by side. */
function StatBox({ title, tint, tip, children }: { title: string; tint: string; tip: HelpText; children: [ReactNode, ReactNode] }) {
  return (
    <Box w="100%" bg={colors.cardBg} border="1px solid" borderColor={colors.border} borderRadius="6px" boxShadow="0 1px 2px rgba(22,22,49,.05)" overflow="hidden">
      <Flex align="center" gap="6px" px={3} py="4px" borderBottom="1px solid" borderColor={colors.border} bg={`color-mix(in srgb, ${tint} 8%, transparent)`}>
        <Box w="8px" h="8px" borderRadius="2px" bg={tint} flexShrink={0} />
        <Text fontSize="12px" fontWeight={700} letterSpacing=".05em" color={colors.darkText}>
          {title}
        </Text>
        <Box flex={1} />
        <Box as="span" display="inline-flex" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          <InfoTip help={tip} size={12} />
        </Box>
      </Flex>
      <Grid templateColumns="minmax(0, 1fr) 1px minmax(0, 1fr)" alignItems="center">
        {children[0]}
        <Box bg={colors.border} alignSelf="stretch" my="8px" />
        {children[1]}
      </Grid>
    </Box>
  );
}

/** One half of a card: two figures side by side, then the ring and its target below. */
function Half({ tint, children, empty, onOpen, hint }: { tint: string; children: ReactNode; empty?: string; onOpen?: () => void; hint: string }) {
  return (
    <Flex
      className={onOpen ? 'pv-half' : undefined}
      direction="column"
      justify="space-evenly"
      align="center"
      gap={2}
      flex={1}
      minW={0}
      px={3}
      py={2}
      bg={`color-mix(in srgb, ${tint} 5%, transparent)`}
      style={{ '--pv-tint': tint } as React.CSSProperties}
      role={onOpen ? 'button' : undefined}
      tabIndex={onOpen ? 0 : undefined}
      cursor={onOpen ? 'pointer' : undefined}
      title={onOpen ? hint : undefined}
      onClick={onOpen}
      onKeyDown={onOpen ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen()) : undefined}
    >
      {empty ? (
        <Flex flex={1} align="center" justify="center">
          <Text fontSize="13px" fontWeight={600} color={colors.mutedText}>
            {empty}
          </Text>
        </Flex>
      ) : (
        children
      )}
    </Flex>
  );
}

function PlantCard({ p, share, onWip, onRpm }: { p: PlantRow; share: number | null; onWip: () => void; onRpm: () => void }) {
  const cRag = rag(p.completion, 'productionCompletion');
  const hRag = rag(p.onHold, 'onHoldPct');
  const sh = shareText(share);
  return (
    <Flex className="pv-card" flex={1} minW={0} direction="column" bg={colors.cardBg} border="1px solid" borderColor={colors.border} borderRadius="10px" overflow="hidden" boxShadow={colors.shadow}>
      <Box px={4} pt={3} pb={2} bg={`linear-gradient(180deg, color-mix(in srgb, ${colors.brand} 7%, transparent), transparent)`}>
        <Flex align="center" gap={2}>
          <Text fontSize="14px" fontWeight={600} color={colors.brand} flex={1} minW={0} truncate title={p.name}>
            {p.name}
          </Text>
          {sh && (
            <Text as="span" flexShrink={0} px="8px" py="2px" borderRadius="999px" bg={colors.brandSoft} color={colors.brand} fontSize="12px" fontWeight={600} whiteSpace="nowrap">
              {sh} Of All Plants
            </Text>
          )}
        </Flex>
        <Flex align="baseline" gap={2} mt={2}>
          <Text fontSize="20px" fontWeight={700} color={colors.darkText} fontVariantNumeric="tabular-nums" lineHeight="1.1">
            <CountUp value={p.cash} format={money} />
          </Text>
          <Text fontSize="14px" fontWeight={600} color={colors.mutedText} whiteSpace="nowrap">
            Cash Tied Up
          </Text>
          <InfoTip help={TIP.cash} size={12} />
        </Flex>
      </Box>
      <Flex flex={1} borderTop="1px solid" borderColor={colors.border}>
        <Half tint={colors.chartBlue} empty={p.wip == null ? 'No Production Orders' : undefined} onOpen={p.wipName ? onWip : undefined} hint={`Open ${p.name}’s WIP orders`}>
          <StatBox title="WIP" tint={colors.chartBlue} tip={TIP.wipPair}>
            <Figure value={p.wip ?? 0} format={money} label="Value" />
            <Figure value={p.open} format={full} label="Open Orders" />
          </StatBox>
          <Ring value={p.completion} target={90} band={cRag} label="Completion" />
        </Half>
        <Box w="1px" bg={colors.border} />
        <Half tint={colors.chartTeal} empty={p.rmpm == null ? 'No Material Held' : undefined} onOpen={p.rpmName ? onRpm : undefined} hint={`Open ${p.name}’s RMPM materials`}>
          <StatBox title="RMPM" tint={colors.chartTeal} tip={TIP.rmpmPair}>
            <Figure value={p.rmpm ?? 0} format={money} label="Cost" />
            <Figure value={p.held ?? 0} format={money} label="On Hold" />
          </StatBox>
          <Ring value={p.onHold} target={5} band={hRag} label="On Hold" />
        </Half>
      </Flex>
    </Flex>
  );
}

type Group = 'wip' | 'rpm';
/** The two groups, in the colours of the card halves; clicking a group's part of a row opens its sheet. */
const GROUPS: Record<Group, { title: string; name: string; tint: string; opens: string; tip: HelpText }> = {
  wip: {
    title: 'WIP',
    name: 'Work In Progress',
    tint: colors.chartBlue,
    opens: 'production orders',
    tip: { what: 'Work in progress: production orders started at the plant and not finished yet. Click a plant’s WIP figures to open its orders.', source: 'SAP WIP data (vw_sap_wip_data) for the selected dates.' },
  },
  rpm: {
    title: 'RMPM',
    name: 'Raw And Packing Material',
    tint: colors.chartTeal,
    opens: 'raw and packing material',
    tip: { what: 'Raw and packing material held at the plant, and how much of it cannot be used now. Click a plant’s RMPM figures to open its materials.', source: 'SAP stock of raw (…RAW) and packing (…PKG) material types for the selected dates.' },
  },
};

const COLS: { key: keyof PlantRow; label: string; tip: HelpText; src: Group | null }[] = [
  { key: 'cash', label: 'Total Cash', tip: TIP.cash, src: null },
  { key: 'wip', label: 'Value', tip: TIP.wip, src: 'wip' },
  { key: 'open', label: 'Open Orders', tip: TIP.open, src: 'wip' },
  { key: 'completion', label: 'Completion', tip: TIP.completion, src: 'wip' },
  { key: 'rmpm', label: 'Cost', tip: TIP.rmpm, src: 'rpm' },
  { key: 'held', label: 'On Hold Value', tip: TIP.held, src: 'rpm' },
  { key: 'onHold', label: 'On Hold %', tip: TIP.onHold, src: 'rpm' },
];

function cellText(key: keyof PlantRow, v: number | null): string {
  if (v == null) return DASH;
  if (key === 'open') return full(v);
  if (key === 'completion' || key === 'onHold') return pct1(v);
  return money(v);
}

function cellRag(key: keyof PlantRow, v: number | null): Rag | null {
  if (key === 'completion') return rag(v, 'productionCompletion');
  if (key === 'onHold') return rag(v, 'onHoldPct');
  return null;
}

// A thin grey line where each group starts: the groups read apart without colour.
const groupEdge = (key: keyof PlantRow) => (key === 'wip' || key === 'rmpm' ? { borderLeft: '1px solid', borderLeftColor: colors.border } : {});
const tintOf = (g: Group | null, pct: number) => (g ? `color-mix(in srgb, ${GROUPS[g].tint} ${pct}%, transparent)` : undefined);

function PlantTable({
  plants,
  total,
  onWip,
  onRpm,
}: {
  plants: PlantRow[];
  total: Record<'wip' | 'open' | 'completion' | 'rmpm' | 'held' | 'onHold' | 'cash', number | null>;
  onWip: (p: PlantRow) => void;
  onRpm: (p: PlantRow) => void;
}) {
  // The part of a row under the pointer: that group's cells light up, so it is clear what a click opens.
  const [hover, setHover] = useState<{ code: string; g: Group } | null>(null);
  const th = { px: 3, py: '9px', fontSize: '13px', fontWeight: 700, textAlign: 'right' as const, whiteSpace: 'nowrap' as const };
  const td = { px: 3, py: '9px', fontSize: '13px', textAlign: 'right' as const, whiteSpace: 'nowrap' as const, fontVariantNumeric: 'tabular-nums' };
  const has = (p: PlantRow, g: Group) => (g === 'wip' ? !!p.wipName : !!p.rpmName);
  // Plant name and Total Cash belong to no group: they open WIP, or RMPM for a plant with no WIP.
  const groupAt = (p: PlantRow, src: Group | null): Group | null => (src ? (has(p, src) ? src : null) : has(p, 'wip') ? 'wip' : has(p, 'rpm') ? 'rpm' : null);
  const open = (p: PlantRow, g: Group | null) => (g === 'wip' ? onWip(p) : g === 'rpm' ? onRpm(p) : undefined);
  const groupHead = (g: Group, span: number) => (
    <Box as="th" {...{ colSpan: span }} px={3} pt="8px" pb="6px" borderBottom="2px solid" borderColor={GROUPS[g].tint} borderLeft="1px solid" borderLeftColor={colors.border} textAlign="center">
      <Flex align="center" justify="center" gap="6px">
        <Box w="9px" h="9px" borderRadius="2px" bg={GROUPS[g].tint} />
        <Text as="span" fontSize="13px" fontWeight={700} color={colors.darkText}>
          {GROUPS[g].title}
        </Text>
        <Text as="span" fontSize="13px" fontWeight={600} color={colors.mutedText}>
          · {GROUPS[g].name}
        </Text>
        <InfoTip help={GROUPS[g].tip} size={12} />
      </Flex>
    </Box>
  );
  return (
    <Box bg={colors.cardBg} border="1px solid" borderColor={colors.border} borderRadius="6px" overflowX="auto">
      <Flex align="center" gap={4} px={4} pt={3} pb={2} wrap="wrap">
        <Text fontSize="16px" fontWeight={700} color={colors.brand}>
          All Plants
        </Text>
        <Text fontSize="12px" color={colors.mutedText}>
          Click a row: its{' '}
          <Text as="span" fontWeight={700} color={GROUPS.wip.tint}>
            WIP
          </Text>{' '}
          part opens the plant’s production orders, its{' '}
          <Text as="span" fontWeight={700} color={GROUPS.rpm.tint}>
            RMPM
          </Text>{' '}
          part its raw and packing material.
        </Text>
      </Flex>
      <Box as="table" w="100%" style={{ borderCollapse: 'collapse' }}>
        <Box as="thead">
          <Box as="tr">
            <Box as="th" {...{ colSpan: 2 }} />
            {groupHead('wip', 3)}
            {groupHead('rpm', 3)}
          </Box>
          <Box as="tr" className="sp-th">
            <Box as="th" {...th} textAlign="left">
              Plant
            </Box>
            {COLS.map((c) => (
              <Box as="th" key={c.key} {...th} {...groupEdge(c.key)}>
                <Flex align="center" justify="flex-end" gap="4px">
                  {c.label} <InfoTip help={c.tip} size={12} />
                </Flex>
              </Box>
            ))}
          </Box>
        </Box>
        <Box as="tbody">
          <Box as="tr" className="pv-item" bg={colors.tableTotalStart} fontWeight={700} borderBottom="1px solid" borderColor={colors.border}>
            <Box as="td" {...td} textAlign="left" color={colors.darkText}>
              Total
            </Box>
            {COLS.map((c) => {
              const v = total[c.key as keyof typeof total];
              const r = cellRag(c.key, v);
              return (
                <Box as="td" key={c.key} {...td} {...groupEdge(c.key)} color={r ? ragCell(r).color : colors.darkText}>
                  {cellText(c.key, v)}
                </Box>
              );
            })}
          </Box>
          {plants.map((p, i) => {
            const rowG = hover?.code === p.code ? hover.g : null;
            const cell = (src: Group | null) => {
              const g = groupAt(p, src);
              return {
                cursor: g ? 'pointer' : undefined,
                onMouseEnter: () => setHover(g ? { code: p.code, g } : null),
                onClick: () => open(p, g),
                title: g ? `Open ${p.name}’s ${GROUPS[g].opens}` : undefined,
              };
            };
            return (
              <Box
                as="tr"
                key={p.code}
                className="pv-item"
                style={{ animationDelay: `${Math.min(i + 1, 12) * 35}ms` }}
                borderBottom="1px solid"
                borderColor={colors.border}
                bg={rowG ? colors.hoverBg : undefined}
                onMouseLeave={() => setHover(null)}
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && open(p, groupAt(p, null))}
                aria-label={`${p.name}: press Enter to open its ${groupAt(p, null) ? GROUPS[groupAt(p, null)!].opens : 'details'}`}
              >
                <Box as="td" {...td} {...cell(null)} textAlign="left" color={colors.darkText} fontWeight={600} boxShadow={rowG ? `inset 3px 0 0 ${GROUPS[rowG].tint}` : undefined}>
                  {p.name}
                </Box>
                {COLS.map((c) => {
                  const v = p[c.key] as number | null;
                  const r = cellRag(c.key, v);
                  const lit = c.src && rowG === c.src;
                  return (
                    <Box
                      as="td"
                      key={c.key}
                      {...td}
                      {...cell(c.src)}
                      {...groupEdge(c.key)}
                      bg={lit ? tintOf(c.src, 8) : undefined}
                      color={r ? ragCell(r).color : colors.darkText}
                      fontWeight={c.key === 'cash' || r ? 700 : 500}
                      style={{ transition: 'background-color 150ms ease' }}
                    >
                      {cellText(c.key, v)}
                    </Box>
                  );
                })}
              </Box>
            );
          })}
        </Box>
      </Box>
    </Box>
  );
}
