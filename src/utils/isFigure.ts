/**
 * True when a figure's second line is just a figure — "88.2M Short", "▲ 4.2%",
 * "1,234" — so it sits BESIDE the big value. A phrase ("15 Of 30 Days",
 * "99.4% Of Month Target", "1,802.5M Still Needed") or a control goes UNDER it.
 * At most one status word may follow the figure (Short / Ahead / Over / Behind).
 */
export const isFigure = (v: unknown): boolean =>
  typeof v === 'string' && /^[▲▼■+−-]?\s*[\d][\d.,]*\s*(%|[MKB])?(\s+(Short|Ahead|Over|Behind))?$/i.test(v.trim());
