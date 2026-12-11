import { manilaISODate } from '@/lib/format';

/** Shared helpers for the franchisor / franchisee analytics pages (sales_records based). */

export interface SaleLite {
  id: string;
  franchise_location_id: string | null;
  sale_date: string;
  total_amount: number;
  status: string;
  created_at: string;
  notes?: string | null;
}

/** Manila calendar date `n` days before today (YYYY-MM-DD). */
export const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return manilaISODate(d);
};

export const sumAmount = (rows: SaleLite[]) => rows.reduce((n, r) => n + Number(r.total_amount), 0);

/** Zero-filled daily totals for the last `days` days (oldest first). */
export const dailySeries = (rows: SaleLite[], days: number) => {
  const m = new Map<string, { total: number; reports: number }>();
  for (let i = days - 1; i >= 0; i--) m.set(daysAgo(i), { total: 0, reports: 0 });
  for (const r of rows) {
    const d = m.get(r.sale_date);
    if (d) {
      d.total += Number(r.total_amount);
      d.reports += 1;
    }
  }
  return [...m.entries()].map(([day, v]) => ({ day, total: Math.round(v.total * 100) / 100, reports: v.reports }));
};

/**
 * Full 7-day buckets ending today (oldest first), so no bucket is a partial week.
 * Each bucket is labelled by its first day.
 */
export const weeklySeries = (rows: SaleLite[], weeks: number) => {
  const buckets = Array.from({ length: weeks }, (_, i) => {
    const endOffset = (weeks - 1 - i) * 7;
    return { start: daysAgo(endOffset + 6), end: daysAgo(endOffset), total: 0, reports: 0 };
  });
  for (const r of rows) {
    const b = buckets.find((x) => r.sale_date >= x.start && r.sale_date <= x.end);
    if (b) {
      b.total += Number(r.total_amount);
      b.reports += 1;
    }
  }
  return buckets.map((b) => ({ ...b, total: Math.round(b.total * 100) / 100 }));
};

/**
 * A comparison is honest only if we actually have data reaching back to the start
 * of the prior window; otherwise a half-empty baseline produces a fake "+900%".
 */
export const hasFullPriorWindow = (rows: SaleLite[], priorStart: string) => {
  if (!rows.length) return false;
  const earliest = rows.reduce((m, r) => (r.sale_date < m ? r.sale_date : m), rows[0].sale_date);
  return earliest <= daysAgoFrom(priorStart, -6);
};

const daysAgoFrom = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00+08:00`);
  d.setDate(d.getDate() - n);
  return manilaISODate(d);
};
