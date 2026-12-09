/**
 * Format ISO date string for display (backend notifications / text content)
 * Replaces 'T' with space, e.g. "2026-07-25T03:32:25" → "2026-07-25 03:32:25"
 */
export function fmtDateTime(isoStr) {
  if (!isoStr) return '待定';
  return String(isoStr).replace('T', ' ');
}

/**
 * Format date only, no time
 */
export function fmtDate(isoStr) {
  if (!isoStr) return '待定';
  return String(isoStr).split('T')[0];
}
