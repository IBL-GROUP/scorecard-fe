import type { SVGProps } from 'react';
import { FiGrid } from 'react-icons/fi';

/**
 * Each dashboard's icon, drawn exactly as the portal draws it on that
 * dashboard's card (authenticator-fe components/dashboard-meta), so a dashboard
 * looks the same in the portal and in this menu.
 *
 * Keyed by menu_item.resource_code. menu_item.icon is not used: it named
 * generic react-icons (a truck for Supply Chain, a share arrow for
 * Distribution) that matched nothing the portal shows.
 */

type IconProps = { size?: number };

const svgProps = (size: number): SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  // The portal draws these at 32px with 1.8; at menu size that reads faint.
  strokeWidth: size < 24 ? 2 : 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
});

const SalesIcon = ({ size = 16 }: IconProps) => (
  <svg {...svgProps(size)}>
    <path d="M4 19h16" />
    <path d="M7 15l3-3 3 2 4-5" />
    <path d="M17 9h3v3" />
  </svg>
);

const SupplyChainIcon = ({ size = 16 }: IconProps) => (
  <svg {...svgProps(size)}>
    <path d="M12 21a9 9 0 1 0-9-9" />
    <path d="M12 12l5-5" />
    <path d="M17 7h-4" />
    <path d="M17 7v4" />
  </svg>
);

const DistributionIcon = ({ size = 16 }: IconProps) => (
  <svg {...svgProps(size)}>
    <rect x="3" y="7" width="13" height="10" rx="2" />
    <path d="M16 10h2l3 3v4h-5" />
    <circle cx="8" cy="18" r="1.75" />
    <circle cx="18" cy="18" r="1.75" />
  </svg>
);

const MarketingIcon = ({ size = 16 }: IconProps) => (
  <svg {...svgProps(size)}>
    <path d="M3 11l16-5v12L3 14v-3z" />
    <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
    <path d="M22 9.5v5" />
  </svg>
);

/** RD Status — a regional distributor's warehouse sending its data up. */
const RdStatusIcon = ({ size = 16 }: IconProps) => (
  <svg {...svgProps(size)}>
    <path d="M3 10l9-6 9 6" />
    <path d="M5 9v11h14V9" />
    <path d="M12 17v-6" />
    <path d="M9.5 13.5L12 11l2.5 2.5" />
  </svg>
);

/** Daily Sales Tracker — a calendar page with sales rising across it (as on its portal card). */
const DailySalesTrackerIcon = ({ size = 16 }: IconProps) => (
  <svg {...svgProps(size)}>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 9h18" />
    <path d="M8 3v4" />
    <path d="M16 3v4" />
    <path d="M7 17l3-3 2 1.5 4-4" />
  </svg>
);

/** Sales Performance (IBL HealthCare) - a gauge (as on its portal card). */
const SalesPerformanceIcon = ({ size = 16 }: IconProps) => (
  <svg {...svgProps(size)}>
    <path d="M4 17a8 8 0 1 1 16 0" />
    <path d="M12 17l4-5" />
    <circle cx="12" cy="17" r="1.5" />
    <path d="M6 13l1.2.7" />
    <path d="M18 13l-1.2.7" />
  </svg>
);

/** One Radar — a radar sweep (as on its portal card). */
const RadarIcon = ({ size = 16 }: IconProps) => (
  <svg {...svgProps(size)}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="5" />
    <path d="M12 12l6-6" />
    <circle cx="15.5" cy="9.5" r="1" />
  </svg>
);

/** Procurement Pulse — a shopping cart (as on its portal card). */
const ProcurementIcon = ({ size = 16 }: IconProps) => (
  <svg {...svgProps(size)}>
    <path d="M3 4h2l2.2 10.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L21 8H6.2" />
    <circle cx="9.5" cy="19.5" r="1.5" />
    <circle cx="17" cy="19.5" r="1.5" />
  </svg>
);

const ICONS_BY_RESOURCE: Record<string, (props: IconProps) => JSX.Element> = {
  SALES_PULSE: SalesIcon,
  SUPPLYCHAIN_PULSE: SupplyChainIcon,
  DISTRIBUTION_PULSE: DistributionIcon,
  MARKETING_ADVANCE_ACTIVITY: MarketingIcon,
  RD_STATUS: RdStatusIcon,
  DAILY_SALES_TRACKER: DailySalesTrackerIcon,
  SALES_PERFORMANCE: SalesPerformanceIcon,
  BRICK_PULSE: RadarIcon,
  PROCUREMENT_PULSE: ProcurementIcon,
};

/** Each dashboard's colour, as on its portal card (authenticator-fe components/dashboard-meta). */
const ACCENTS: Record<string, string> = {
  SALES_PULSE: '#c05621',
  SUPPLYCHAIN_PULSE: '#233A87',
  DISTRIBUTION_PULSE: '#0f766e',
  MARKETING_ADVANCE_ACTIVITY: '#6d28d9',
  RD_STATUS: '#be123c',
  DAILY_SALES_TRACKER: '#2A6E9E',
  SALES_PERFORMANCE: '#a21caf',
  BRICK_PULSE: '#b45309',
  PROCUREMENT_PULSE: '#15803d',
};
export const dashboardAccent = (resourceCode: string) => ACCENTS[resourceCode] ?? '#233A87';

/** The icon for a dashboard; a plain grid for one the portal has no art for. */
export function DashboardIcon({ resourceCode, size = 16 }: { resourceCode: string; size?: number }) {
  const Icon = ICONS_BY_RESOURCE[resourceCode];
  return Icon ? <Icon size={size} /> : <FiGrid size={size} />;
}
