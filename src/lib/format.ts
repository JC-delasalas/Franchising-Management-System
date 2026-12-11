/**
 * One place for number, money and date formatting so every screen agrees.
 * Locale is en-PH, currency PHP, timezone Asia/Manila (where branches operate).
 */
const LOCALE = 'en-PH';
const TZ = 'Asia/Manila';

const pesoFmt = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'PHP', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pesoWholeFmt = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'PHP', maximumFractionDigits: 0 });
const pesoCompactFmt = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'PHP', notation: 'compact', maximumFractionDigits: 1 });
const intFmt = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });

const toNum = (v: unknown) => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** ₱12,345.60 — use in tables and documents (always 2 decimals, never mixed). */
export const peso = (v: unknown) => pesoFmt.format(toNum(v));
/** ₱12,346 — use in KPI tiles where centavos are noise. */
export const pesoWhole = (v: unknown) => pesoWholeFmt.format(toNum(v));
/** ₱1.2M — chart axes only; the exact value must be reachable (tooltip/table). */
export const pesoCompact = (v: unknown) => pesoCompactFmt.format(toNum(v));
export const integer = (v: unknown) => intFmt.format(toNum(v));

/** Signed percentage change, or null when there is no baseline to compare. */
export const pctChange = (current: number, previous: number): number | null =>
  previous > 0 ? ((current - previous) / previous) * 100 : null;

export const formatPct = (v: number | null, digits = 1) =>
  v === null || !Number.isFinite(v) ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(digits)}%`;

export const date = (v: string | Date | null | undefined, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }) =>
  v ? new Intl.DateTimeFormat(LOCALE, { timeZone: TZ, ...opts }).format(new Date(v)) : '—';

export const dateTime = (v: string | Date | null | undefined) =>
  date(v, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

/** "3 days ago" style, with the absolute time available via title attribute. */
export const relative = (v: string | Date | null | undefined) => {
  if (!v) return '—';
  const diff = (new Date(v).getTime() - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });
  const steps: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, 'second'], [60, 'minute'], [24, 'hour'], [7, 'day'], [4.345, 'week'], [12, 'month'], [Infinity, 'year'],
  ];
  let value = diff;
  for (const [size, unit] of steps) {
    if (Math.abs(value) < size) return rtf.format(Math.round(value), unit);
    value /= size;
  }
  return date(v);
};

/** Manila calendar date as YYYY-MM-DD (for comparing against `date` columns). */
export const manilaISODate = (d = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

export const plural = (n: number, one: string, many = `${one}s`) => `${integer(n)} ${n === 1 ? one : many}`;
