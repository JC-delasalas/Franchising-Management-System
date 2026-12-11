import React, { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Plus, Receipt } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Kpi, Panel, EmptyState, ErrorState, RowsSkeleton, Segmented } from '@/components/app-shell/primitives';
import { StatusBadge } from '@/components/app-shell/StatusBadge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { date, dateTime, integer, pctChange, peso, pesoCompact, pesoWhole, plural } from '@/lib/format';
import { dailySeries, daysAgo, hasFullPriorWindow, sumAmount, type SaleLite } from '@/components/analytics/sales-analytics';

/**
 * Branch performance (franchisee).
 *
 * Kept deliberately simple (CLAUDE.md: no enterprise dashboards for franchisees):
 * three KPIs, one trend chart, recent reports. RLS limits rows to the franchisee's
 * own branches. Figures use APPROVED reports; pending ones are shown separately so
 * the owner understands why a number may look low.
 */

type Period = '7' | '30' | '90';

const trimUnreviewed = <T extends { day: string; reports: number }>(series: T[], pending: SaleLite[]) => {
  const pendingDays = new Set(pending.map((p) => p.sale_date));
  let end = series.length;
  while (end > 1 && series[end - 1].reports === 0 && (pendingDays.has(series[end - 1].day) || end === series.length)) end--;
  return series.slice(0, end);
};

interface Loc {
  id: string;
  name: string;
}

const ChartTooltip: React.FC<{ active?: boolean; payload?: { payload: { day: string; total: number; reports: number } }[] }> = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="font-medium">{date(p.day, { weekday: 'short', month: 'short', day: 'numeric' })}</p>
      <p className="num mt-0.5">{p.reports ? peso(p.total) : 'No approved report'}</p>
    </div>
  );
};

const FranchiseeAnalytics: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const period = (['7', '30', '90'].includes(params.get('period') ?? '') ? params.get('period') : '30') as Period;
  const days = Number(period);
  const branchParam = params.get('branch') ?? 'all';

  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v === 'all') next.delete(k);
    else next.set(k, v);
    setParams(next, { replace: true });
  };

  const curStart = daysAgo(days - 1);
  const prevStart = daysAgo(days * 2 - 1);

  const { data, isLoading, isError, refetch, dataUpdatedAt } = useQuery({
    queryKey: ['branch-performance', days],
    staleTime: 60_000,
    queryFn: async () => {
      const [locs, sales] = await Promise.all([
        supabase.from('franchise_locations').select('id, name').order('name'),
        supabase
          .from('sales_records')
          .select('id, franchise_location_id, sale_date, total_amount, status, created_at, notes')
          .gte('sale_date', prevStart)
          .order('sale_date', { ascending: false })
          .limit(2000),
      ]);
      if (locs.error) throw locs.error;
      if (sales.error) throw sales.error;
      return { locs: (locs.data ?? []) as Loc[], sales: (sales.data ?? []) as SaleLite[] };
    },
  });

  const locs = data?.locs ?? [];
  const branch = locs.some((l) => l.id === branchParam) ? branchParam : 'all';
  const locName = useMemo(() => new Map(locs.map((l) => [l.id, l.name])), [locs]);
  const scopeLabel = branch === 'all' ? (locs.length > 1 ? 'All my branches' : locs[0]?.name ?? 'My branch') : locName.get(branch) ?? 'Branch';

  const model = useMemo(() => {
    if (!data) return null;
    const rows = branch === 'all' ? data.sales : data.sales.filter((s) => s.franchise_location_id === branch);
    const approved = rows.filter((s) => s.status === 'approved');
    const cur = approved.filter((s) => s.sale_date >= curStart);
    const prev = approved.filter((s) => s.sale_date < curStart);
    const comparable = hasFullPriorWindow(approved, prevStart);
    const total = sumAmount(cur);
    const dayKey = (s: SaleLite) => `${s.franchise_location_id}:${s.sale_date}`;
    const reportDays = new Set(cur.map(dayKey)).size;
    const prevDays = new Set(prev.map(dayKey)).size;
    const avg = reportDays ? total / reportDays : null;
    // Compare average per reported day, not totals: days still under review would
    // otherwise show up as a fake drop.
    const prevAvg = prevDays ? sumAmount(prev) / prevDays : 0;
    const pending = rows.filter((s) => s.status === 'pending');
    return {
      total,
      change: comparable && avg !== null ? pctChange(avg, prevAvg) : undefined,
      comparable,
      avg,
      reportDays,
      pending,
      pendingTotal: sumAmount(pending),
      // Trailing days whose reports are still pending would plot as a misleading drop to ₱0,
      // so the line stops at the last day head office has reviewed.
      series: trimUnreviewed(dailySeries(cur, days), pending),
      underReviewDays: new Set(pending.filter((s) => s.sale_date >= curStart).map((s) => s.sale_date)).size,
      recent: rows.slice(0, 10),
    };
  }, [data, branch, curStart, prevStart, days]);

  const periodLabel = days === 7 ? 'Last 7 days' : `Last ${days} days`;
  const multi = locs.length > 1;

  return (
    <>
      <PageHeader
        title="Branch performance"
        description="Your approved sales and the reports you have sent to head office."
        meta={dataUpdatedAt ? <span>Updated {dateTime(new Date(dataUpdatedAt))}</span> : undefined}
        actions={
          <>
            {multi && (
              <Select value={branch} onValueChange={(v) => setParam('branch', v)}>
                <SelectTrigger className="h-8 w-56 text-sm" aria-label="Branch">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All my branches</SelectItem>
                  {locs.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Segmented
              label="Period"
              value={period}
              onChange={(v) => setParam('period', v)}
              options={[
                { value: '7', label: '7 days' },
                { value: '30', label: '30 days' },
                { value: '90', label: '90 days' },
              ]}
            />
            <Button asChild size="sm">
              <Link to="/franchisee/sales-upload">
                <Plus aria-hidden="true" />
                Submit sales report
              </Link>
            </Button>
          </>
        }
      />
      <PageBody>
        {isError ? (
          <div className="rounded-lg border bg-card">
            <ErrorState title="We couldn't load your sales." onRetry={() => refetch()} />
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <Kpi
                label="Approved sales"
                period={periodLabel}
                loading={isLoading}
                value={model ? pesoWhole(model.total) : '—'}
                hint={model && model.pending.length ? 'Reports under review not included' : undefined}
              />
              <Kpi
                label="Average per day"
                period={periodLabel}
                loading={isLoading}
                value={model?.avg != null ? pesoWhole(model.avg) : '—'}
                change={model?.change}
                hint={model ? (model.change !== undefined ? 'vs previous period' : plural(model.reportDays, 'reported day')) : undefined}
              />
              <Kpi
                label="Waiting for review"
                period="Sent to head office"
                loading={isLoading}
                value={model ? integer(model.pending.length) : '—'}
                hint={model && model.pending.length ? `${peso(model.pendingTotal)} not yet counted` : 'Nothing waiting'}
              />
            </div>

            <Panel
              title="Approved sales per day"
              description={`${periodLabel} · ${scopeLabel}${model && model.underReviewDays ? ` · ${plural(model.underReviewDays, 'day')} still under review not shown` : ''}`}
            >
              <div className="h-[260px] px-2 pb-2 pt-4">
                {isLoading ? (
                  <div className="h-full animate-pulse rounded bg-muted/60" />
                ) : model && model.total > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={model.series} margin={{ top: 4, right: 12, bottom: 0, left: 4 }}>
                      <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                      <XAxis
                        dataKey="day"
                        tickLine={false}
                        axisLine={false}
                        minTickGap={32}
                        tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                        tickFormatter={(d) => date(d, { month: 'short', day: 'numeric' })}
                      />
                      <YAxis width={64} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} tickFormatter={(v) => pesoCompact(v)} />
                      <Tooltip content={<ChartTooltip />} cursor={{ stroke: 'hsl(var(--border-strong))', strokeWidth: 1 }} />
                      <Area
                        type="monotone"
                        dataKey="total"
                        stroke="hsl(var(--chart-1))"
                        strokeWidth={2}
                        fill="hsl(var(--chart-1))"
                        fillOpacity={0.1}
                        activeDot={{ r: 4, strokeWidth: 2, stroke: 'hsl(var(--card))' }}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState
                    icon={Receipt}
                    title="No approved sales in this period"
                    description="Once head office approves your sales reports, they show here."
                    action={{ label: 'Submit sales report', href: '/franchisee/sales-upload' }}
                    compact
                  />
                )}
              </div>
            </Panel>

            <Panel title="Recent sales reports" description={`Latest 10 · ${scopeLabel}`}>
              {isLoading ? (
                <RowsSkeleton rows={5} />
              ) : model && model.recent.length ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Sales date</TableHead>
                      {multi && branch === 'all' && <TableHead>Branch</TableHead>}
                      <TableHead className="hidden sm:table-cell">Sent</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Reported sales (₱)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {model.recent.map((s) => (
                      <TableRow key={s.id}>
                        <TableCell className="num whitespace-nowrap font-medium">{date(s.sale_date, { weekday: 'short', month: 'short', day: 'numeric' })}</TableCell>
                        {multi && branch === 'all' && <TableCell>{locName.get(s.franchise_location_id ?? '') ?? '—'}</TableCell>}
                        <TableCell className="num hidden whitespace-nowrap text-muted-foreground sm:table-cell" title={dateTime(s.created_at)}>
                          {date(s.created_at, { month: 'short', day: 'numeric' })}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={s.status} />
                          {s.status === 'rejected' && s.notes && <p className="mt-1 max-w-xs text-xs text-muted-foreground">{s.notes}</p>}
                        </TableCell>
                        <TableCell className="num text-right">{peso(s.total_amount)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <EmptyState icon={Receipt} title="No sales reports yet" description="Submit your daily sales so head office can review them." action={{ label: 'Submit sales report', href: '/franchisee/sales-upload' }} />
              )}
            </Panel>
          </>
        )}
      </PageBody>
    </>
  );
};

export default FranchiseeAnalytics;
