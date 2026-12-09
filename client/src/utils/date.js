/**
 * Format ISO datetime string to Beijing time (UTC+8).
 * Server stores naive local strings (Beijing time, no timezone suffix);
 * parse them as UTC+8 and always display Beijing wall-clock time so the
 * shown time is identical regardless of the visitor's browser timezone.
 */
export function fmtDateTime(iso) {
  if (!iso) return '-';
  const d = parseCnTime(iso);
  if (!d) return iso.slice(0, 19).replace('T', ' ');
  const t = new Date(d.getTime() + 8 * 3600 * 1000);
  const y = t.getUTCFullYear();
  const m = String(t.getUTCMonth() + 1).padStart(2, '0');
  const day = String(t.getUTCDate()).padStart(2, '0');
  const h = String(t.getUTCHours()).padStart(2, '0');
  const min = String(t.getUTCMinutes()).padStart(2, '0');
  const s = String(t.getUTCSeconds()).padStart(2, '0');
  return `${y}-${m}-${day} ${h}:${min}:${s}`;
}

/**
 * Format ISO date string to Beijing date (no time).
 */
export function fmtDate(iso) {
  if (!iso) return '-';
  const d = parseCnTime(iso);
  if (!d) return iso.slice(0, 10);
  const t = new Date(d.getTime() + 8 * 3600 * 1000);
  const y = t.getUTCFullYear();
  const m = String(t.getUTCMonth() + 1).padStart(2, '0');
  const day = String(t.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Parse a datetime-local string (e.g. "2026-08-14T08:00" or "2026-08-14 08:00") as
 * China Standard Time (UTC+8). Strings without a timezone suffix are naive local
 * strings produced by the server; treating them as Beijing time keeps the
 * client's status calculation consistent with the server.
 */
export function parseCnTime(iso) {
  if (!iso) return null;
  let s = String(iso).replace(' ', 'T');
  if (!/Z$|[+-]\d{2}:?\d{2}$/.test(s)) s += '+08:00';
  const d = new Date(s);
  return isNaN(d) ? null : d;
}
