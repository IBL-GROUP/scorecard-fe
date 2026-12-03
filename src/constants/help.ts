// Plain-language help for every number on Supply Chain Pulse 2.0.
//
// One entry per PRD item (EX-, RV-, IN-, OP-, DH- IDs from
// "Supply-Chain-Pulse-2.0-Executive-Dashboard-PRD-v2.md", section 4).
// `what` is one short sentence on what the number is; `source` gives the
// formula in plain words and, for KPIs, the RAG band (see features/kpiThresholds.ts).
// The ? icons across the 2.0 screens read from this one place.

export interface HelpText {
  what: string;
  source: string;
}

const h = (what: string, source: string): HelpText => ({ what, source });

export const KPI_HELP: Record<string, HelpText> = {
  // ── Executive Overview ──
  'EX-01': h(
    'Sales so far as a % of the IBL target due to date.',
    'Sales (TP) ÷ IBL target to date × 100. Green ≥ 100%, Amber 90–99.9%, Red < 90%.',
  ),
  'EX-02': h(
    'Where the month will end against the IBL target if the current daily pace holds.',
    '(Sales ÷ days gone × total days) ÷ full-month IBL target × 100, for a single month that includes today; a finished month shows its final figure. Green ≥ 100%, Amber 95–99.9%, Red < 95%.',
  ),
  'EX-03': h(
    'EFP sales so far as a % of the TSCL budget due to date.',
    'EFP sales ÷ budget to date × 100. Green ≥ 100%, Amber 90–99.9%, Red < 90%.',
  ),
  'EX-04': h(
    'Total days of stock cover as a % of the benchmark cover days.',
    'Total cover days ÷ benchmark × 100, with the benchmark weighted by each class’s daily target (classes with a benchmark only). Green 80–120%, Amber 60–79% or 121–150%, Red outside.',
  ),
  'EX-05': h(
    'The share of SKUs whose stock is above their threshold across the network.',
    'SKUs above threshold ÷ all SKUs × 100; the lowest branch comes from the branch service data. Green ≥ 90%, Amber 80–89.9%, Red < 80%.',
  ),
  'EX-06': h(
    'The share of ordered quantity that was delivered to customers.',
    'Delivered quantity ÷ ordered quantity × 100. Green ≥ 95%, Amber 90–94.9%, Red < 90%.',
  ),
  'EX-07': h(
    'Cash tied up in finished goods, work in progress and raw and packing material.',
    'Finished goods at cost + WIP value + RMPM value. No target: judged on its trend.',
  ),
  'EX-08': h(
    'Cash that could be released by bringing stock back down to benchmark.',
    'Per class: cover days above benchmark × daily target × (stock at cost ÷ stock at TP), summed and shown as a % of finished goods at cost. Green ≤ 10%, Amber 10.1–20%, Red > 20%.',
  ),
  'EX-09': h(
    'The share of active regional distributors (RDs) that reported stock today.',
    'RDs that reported today ÷ all active RDs × 100. Green ≥ 90%, Amber 75–89.9%, Red < 75%.',
  ),
  'EX-10': h(
    'The supply chain problems, wins and data gaps that need attention now, ranked.',
    'Fixed rules on the loaded data flag red KPIs, branch × class service below 80%, classes below threshold or above 1.5× benchmark, channels below 90% fill, RDs silent over 3 days and over 10% of material blocked or in inspection. They also list releasable excess, KPIs on target, and stale or missing stock, benchmark and RD data.',
  ),
  'EX-11': h(
    'The date of the latest stock snapshot, and when the screen last loaded.',
    'Stock snapshot date from the closing inventory. Age in days: Green ≤ 1, Amber 2, Red > 2.',
  ),

  // ── Revenue & Plan ──
  'RV-01': h('What we sold in the period, at trade price.', 'Sum of sales amounts, compared with the previous period or the same period last year.'),
  'RV-05': h(
    'The daily sales needed for the rest of the month to hit target, against the current daily pace.',
    'Required = (full-month target − sales) ÷ days left. Current = sales ÷ days gone.',
  ),
  'RV-06': h(
    'Monthly achievement against the IBL target, by class, over the last 6 months.',
    'Sales ÷ IBL target per class per month; Total = all sales ÷ all targets each month. Same bands as sales achievement to date.',
  ),
  'RV-07': h('Monthly achievement against the TSCL budget, by class, over the last 6 months.', 'Sales ÷ TSCL budget per class per month.'),
  'RV-08': h(
    'How much each class adds to or takes from the gap to plan this month.',
    'Per class: sales − month target × days gone ÷ total days. Steps run from the target to date to actual sales.',
  ),
  'RV-09': h('Each class’s share of sales, this period against the comparison period.', 'Class sales ÷ total sales, for both periods.'),
  'RV-10': h('The share of our product range that sold in the period.', 'SKUs sold ÷ SKUs in the range × 100, per class.'),
  'RV-11': h(
    'The IBL sales target as a % of the TSCL budget, by class.',
    'IBL target ÷ TSCL budget × 100, per class and in total. Green 95–105%, Amber 90–94.9% or 105.1–110%, Red outside.',
  ),
  'RV-12': h('Classes ranked from furthest ahead of plan to furthest behind this month.', 'Ranked by each class’s current-month achievement against the IBL target.'),
  'RV-13': h('Sales, SKUs sold and share of sales, by class.', 'Share = class sales ÷ total sales × 100, to 1 decimal.'),
  'RV-14': h(
    'How much of the month’s IBL sales target has been achieved.',
    'Sales ÷ IBL target × 100, shown with sales, the full-month target and the target to date. A target of 0 shows “—”.',
  ),
  'RV-15': h('How much of the month’s TSCL budget has been achieved.', 'EFP sales ÷ TSCL budget × 100, shown with the budget and the budget to date.'),
  'RV-16': h('How far through the selected period we are, in days.', 'Days gone ÷ total days × 100, rounded. Total days run from the 1st of the From month to the end of the To month.'),

  // ── Inventory & Working Capital ──
  'IN-02': h('What our finished-goods stock is worth at cost.', 'Finished-goods stock at cost; the trade-price value is in the caption.'),
  'IN-05': h(
    'Planned sales that current stock cannot cover up to the threshold.',
    'Per class below threshold: (threshold − cover days) × daily target. Red when any class A has a shortfall.',
  ),
  'IN-06': h('The share of SKUs whose stock is below their threshold.', 'SKUs below threshold ÷ all SKUs × 100. Green ≤ 10%, Amber 10.1–20%, Red > 20%.'),
  'IN-07': h('Each class’s cover days against its benchmark and threshold.', 'Bar = cover days, tick = benchmark, shaded zone = below threshold.'),
  'IN-08': h('Where the excess cash in finished goods sits, by class.', 'Finished goods at cost less each class’s excess gives the right-sized stock; shortfall classes are shown separately.'),
  'IN-09': h('Supply chain cash at each of the last 6 month-ends, by stage.', 'Finished goods at cost, WIP value and RMPM value at each month-end.'),
  'IN-10': h('The share of SKUs above threshold in each branch, by class.', 'SKUs above threshold ÷ all SKUs per branch and class, all branches. Same bands as service level.'),
  'IN-11': h('The branch with the lowest service level, which needs help first.', 'Simple average of each branch’s class percentages, not weighted by SKUs.'),
  'IN-12': h('Average cover days of each class in each branch.', 'Average cover days of the class’s SKUs per branch, coloured against the class benchmark.'),
  'IN-13': h(
    'Each class’s benchmark and threshold cover days, and how many SKUs it has.',
    'Benchmark, threshold and effective date per class; the SKU count is the whole range, not filtered. 0 or missing shows “—”.',
  ),
  'IN-14': h('Days of stock each class holds, with its value and quantity.', 'Cover days at TP or EFP, stock value and quantity per class and in total.'),
  'IN-15': h('Each class’s cover days against its threshold.', 'Threshold cover days and actual cover days per class.'),
  'IN-16': h('How many SKUs in each class are above and below threshold.', 'Count of SKUs above and below threshold per class.'),
  'IN-17': h(
    'Cover days of each SKU in each branch.',
    'Class rows average their SKUs. The Total column is a simple average of branches with a value, not stock-weighted.',
  ),

  // ── Fulfilment & Operations ──
  'OP-02': h('Ordered units that have not been delivered yet.', 'Sum of ordered − delivered, where ordered is more than delivered.'),
  'OP-03': h('The fill rate of each channel, showing which are under-served.', 'Delivered ÷ ordered per channel type. Same bands as order fill rate.'),
  'OP-04': h('How many materials have a delivery rate below 90%.', 'Materials with delivered ÷ ordered below 90%, out of all materials.'),
  'OP-05': h('The 10 materials with the most undelivered quantity.', 'Top 10 by unfulfilled quantity, with their running share of all unfulfilled quantity.'),
  'OP-06': h('Cash tied up in work in progress (production).', 'Sum of WIP value. Uses the dates only; other filters are not applied.'),
  'OP-07': h(
    'The share of production order quantity that has been received.',
    'Good received quantity ÷ item quantity × 100. Green ≥ 90%, Amber 75–89.9%, Red < 75%.',
  ),
  'OP-08': h('Production orders that have not been fully received yet.', 'Distinct orders whose received quantity is below the item quantity.'),
  'OP-09': h('WIP value by plant, split by material type.', 'Sum of WIP value per plant, stacked by material type.'),
  'OP-10': h('Cash tied up in raw and packing material (RMPM).', 'Sum of RMPM total value. Uses the dates only.'),
  'OP-11': h(
    'The share of raw and packing material value that cannot be used today.',
    '(Blocked + quality inspection + restricted + returns) ÷ total value × 100. Green ≤ 5%, Amber 5.1–10%, Red > 10%.',
  ),
  'OP-12': h('Where unusable raw and packing material sits, and in what state.', 'Each plant’s RMPM value, split by stock state.'),
  'OP-14': h('Ordered and delivered quantity per material and channel.', 'Every row of the dispatch vs order data.'),
  'OP-15': h('Production orders in progress, by plant and material type.', 'Every row of the WIP data.'),
  'OP-16': h('Raw and packing material held, by stock state and plant.', 'Every row of the RMPM data.'),

  // ── Distribution & Data Health ──
  'DH-02': h('Distributor stock value reported today.', 'Sum of stock value for RDs with stock reported today.'),
  'DH-03': h('Distributor stock known only from older reports, not from today’s.', 'Last reported stock value of RDs that have not reported today. As a share of the total: Green 0%, Amber ≤ 10%, Red > 10%.'),
  'DH-04': h('RDs grouped by how many days since their last stock report.', 'Days since the last report, grouped as 0, 1, 2–3, 4–7 and over 7.'),
  'DH-05': h('The share of each branch’s RDs that reported stock today.', 'RDs that reported today ÷ all RDs in the branch × 100.'),
  'DH-06': h('Distributors silent for more than 7 days, who need escalation.', 'RDs with no report for over 7 days, largest last-reported stock first.'),
  'DH-07': h('How many days old the stock data is.', 'Today − stock snapshot date. Green ≤ 1 day, Amber 2 days, Red > 2 days.'),
  'DH-08': h(
    'Whether this month’s targets, budget and benchmarks are loaded.',
    'Checks the IBL target and budget are above 0, and every class has a benchmark and threshold.',
  ),
  'DH-09': h('Sales with no class (Others) as a share of total sales.', 'Others sales ÷ total sales × 100. Green ≤ 2%, Amber 2.1–5%, Red > 5%.'),
  'DH-10': h('The date of the benchmark version each class is judged against.', 'Effective date of each class’s benchmark.'),
  'DH-11': h('Distributor stock reported today, in units and value.', 'Sum of today’s reported stock quantity and value, with its share of the total.'),
  'DH-12': h('Distributor stock from the RDs’ last earlier reports.', 'Sum of last reported stock quantity and value, with its share of the total.'),
  'DH-13': h('All distributor stock in hand, from today’s and earlier reports.', 'Current stock + previous stock.'),
  'DH-14': h('Each distributor’s stock reporting status.', 'Every row of the RD status data; an RD counts as reported when today’s stock quantity is above 0.'),
};

// Items repeated on more than one tab share the Overview's text.
const SAME_AS: Record<string, string> = {
  'RV-02': 'EX-01',
  'RV-03': 'EX-02',
  'RV-04': 'EX-03',
  'IN-01': 'EX-07',
  'IN-03': 'EX-04',
  'IN-04': 'EX-08',
  'OP-01': 'EX-06',
  'OP-13': 'EX-05',
  'DH-01': 'EX-09',
};

export function helpFor(id: string): HelpText | undefined {
  return KPI_HELP[id] ?? KPI_HELP[SAME_AS[id] ?? ''];
}

/**
 * Help keys used by the reusable design-system cards copied from DSR-test-fe
 * (BreakdownTable, BranchHighlights, InventoryHighlights). The "what" text is
 * the design system's; the source line is generic because each scorecard
 * screen that uses a card supplies its own data.
 */
const ON_SCREEN = 'Worked out from the data already on the screen.';

export const HELP = {
  behindTarget: h('How many are below 100% of target, and which is furthest behind.', ON_SCREEN),
  bestTarget: h('The highest sales as a % of target.', ON_SCREEN),
  biggestDrop: h('The largest fall in sales value against {prev}, or the smallest growth if nothing fell.', ON_SCREEN),
  colAch: h('Sales as a % of target, where 100% means on target.', ON_SCREEN),
  colGrowth: h('Sales growth against {prev}.', ON_SCREEN),
  colSales: h('Sales in {cur}.', ON_SCREEN),
  colShare: h('This row’s share of the total sales shown.', ON_SCREEN),
  colTarget: h('Target (TP) or budget (EFP) for the selected days.', ON_SCREEN),
  deadStock: h('Items we hold stock of but did not sell at all in the selected days.', ON_SCREEN),
  fastestGrowing: h('The biggest % growth against {prev}.', ON_SCREEN),
  overstock: h('Items holding more than 90 days of sales, and the cash tied up in them.', ON_SCREEN),
  stockOnHand: h('The stock value we hold now, and how many days it lasts at the current sales rate.', ON_SCREEN),
  stockOutRisk: h('Items that will run out within 7 days if they keep selling at today’s rate.', ON_SCREEN),
  topBySales: h('The one with the highest sales in the selected days, and its share of all sales.', ON_SCREEN),
  whereStock: h('How stock value splits between branches and distributors (RDs), and who holds the most.', ON_SCREEN),
} satisfies Record<string, HelpText>;

/** The Pulse tab's own parts (the band's figures use the EX entries above). */
export const PULSE_HELP = {
  status: h(
    'How many of the headline supply chain KPIs are off target.',
    'Each of the seven supply chain health KPIs is judged against its band: "All on target", "N to watch" (amber) or "N below target" (red).',
  ),
  wcBar: h(
    'Working capital split into finished goods, WIP and RMPM, with the excess hatched.',
    'Finished goods at cost + WIP value + RMPM value; the hatched part is finished-goods stock above benchmark.',
  ),
  health: h(
    'Each headline supply chain KPI against its target.',
    'Bar = the KPI’s value, tick = its target, colour = its band, for service level, fill rate, coverage, excess, production completion, RMPM on hold and RD reporting. A row opens the KPI on its tab.',
  ),
  serviceGrid: h(
    'Every branch’s service level, class by class, lowest first.',
    'Share of SKUs above threshold per branch and class, lowest branch average first. Green ≥ 90%, Amber 80–89.9%, Red < 80%; a cell opens that class at that branch.',
  ),
} satisfies Record<string, HelpText>;

/** Summary's inventory cards (the others use the KPI entries above). */
export const SUMMARY_HELP = {
  inventory: h(
    'Finished-goods stock at trade price, with its units and its value at cost.',
    'Stock on the latest closing date in the period: quantity × trade price, quantity, and quantity × item cost. Covers Searle’s five business lines, storage locations 80xx, 8206 and 8210.',
  ),
  inventoryTarget: h(
    'The stock we should hold: benchmark cover days at today’s daily sales target.',
    'Benchmark days (weighted by each class’s daily target) × daily target (month IBL target ÷ days), at trade price. Inventory ÷ this gives the coverage index.',
  ),
} satisfies Record<string, HelpText>;
