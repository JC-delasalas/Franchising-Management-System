import React, { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3, Info } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Kpi, Panel, EmptyState, ErrorState, RowsSkeleton, Segmented } from '@/components/app-shell/primitives';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { date, dateTime, formatPct, integer, pctChange, peso, pesoCompact, pesoWhole, plural } from '@/lib/format';
import { daysAgo, hasFullPriorWindow, sumAmount, weeklySeries, type SaleLite } from '@/components/analytics/sales-analytics';

/**
 * Network analytics (head office).
 *
 * Basis: APPROVED sales reports only — pending reports are counted separately and
 * never mixed into performance figures. Comparisons are shown only when the prior
 * window is fully covered by data. No ranking language ("worst branch") — branches
 * are listed by sales, and missing reports are framed as "reporting days".
 */

type Weeks = '4' | '8' | '12';

interface Loc {
  id: string;
  name: string;
  location_code: string | null;
  city: string | null;
  status: string;
  franchise: { name: string } | null;
}

const axisTick = { fontSize: 11, fill: 'hsl(var(--muted-foreground))' };

const WeekTooltip: React.FC<{ active?: boolean; payload?: { payload: { start: string; end: string; total: number; reports: number } }[] }> = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="font-medium">
        {date(p.start, { month: 'short', day: 'numeric' })} – {date(p.end, { month: 'short', day: 'numeric' })}
      </p>
      <p className="num mt-0.5">{peso(p.total)}</p>
      <p className="text-muted-foreground">{plural(p.reports, 'approved report')}</p>
    </div>
  );
};

const BrandTooltip: React.FC<{ active?: boolean; payload?: { payload: { brand: string; sales: number; branches: number } }[] }> = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="font-medium">{p.brand}</p>
      <p className="num mt-0.5">{peso(p.sales)}</p>
      <p className="text-muted-foreground">{plural(p.branches, 'branch', 'branches')}</p>
    </div>
  );
};

const FranchisorAnalytics: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const weeksParam = (['4', '8', '12'].includes(params.get('weeks') ?? '') ? params.get('weeks') : '4') as Weeks;
  const weeks = Number(weeksParam);
  const days = weeks * 7;
  const curStart = daysAgo(days - 1);
  const prevStart = daysAgo(days * 2 - 1);

  const { data, isLoading, isError, refetch, dataUpdatedAt } = useQuery({
    queryKey: ['network-analytics', weeks],
    staleTime: 60_000,
    queryFn: async () => {
      const [locs, sales] = await Promise.all([
        supabase.from('franchise_locations').select('id, name, location_code, city, status, franchise:franchises(name)').order('name'),
        supabase
          .from('sales_records')
          .select('id, franchise_location_id, sale_date, total_amount, status, created_at')
          .gte('sale_date', prevStart)
          .order('sale_date')
          .limit(10000),
      ]);
      if (locs.error) throw locs.error;
      if (sales.error) throw sales.error;
      return { locs: (locs.data ?? []) as unknown as Loc[], sales: (sales.data ?? []) as SaleLite[] };
    },
  });

  const model = useMemo(() => {
    if (!data) return null;
    const approved = data.sales.filter((s) => s.status === 'approved');
    const cur = approved.filter((s) => s.sale_date >= curStart);
    const prev = approved.filter((s) => s.sale_date < curStart);
    const comparable = hasFullPriorWindow(approved, prevStart);
    const pending = data.sales.filter((s) => s.status === 'pending');

    const branches = data.locs
      .map((l) => {
        const c = cur.filter((s) => s.franchise_location_id === l.id);
        const p = prev.filter((s) => s.franchise_location_id === l.id);
        const reportDays = new Set(c.map((s) => s.sale_date)).size;
        const prevDays = new Set(p.map((s) => s.sale_date)).size;
        const sales = sumAmount(c);
        const avg = reportDays ? sales / reportDays : null;
        const lastAll = data.sales.filter((s) => s.franchise_location_id === l.id).map((s) => s.sale_date).sort().pop() ?? null;
        return {
          id: l.id,
          name: l.name,
          code: l.location_code,
          city: l.city,
          brand: l.franchise?.name ?? '—',
          sales,
          reportDays,
          avg,
          // Average per reported day vs prior — robust to days still under review.
          change: comparable && avg !== null && prevDays ? pctChange(avg, sumAmount(p) / prevDays) : null,
          last: lastAll,
        };
      })
      .sort((a, b) => b.sales - a.sales);

    const brandMap = new Map<string, { brand: string; sales: number; branches: number }>();
    for (const b of branches) {
      const e = brandMap.get(b.brand) ?? { brand: b.brand, sales: 0, branches: 0 };
      e.sales += b.sales;
      e.branches += 1;
      brandMap.set(b.brand, e);
    }
    const brands = [...brandMap.values()].sort((a, b) => b.sales - a.sales);

    const reporting = branches.filter((b) => b.reportDays > 0).length;
    const totalReportDays = branches.reduce((n, b) => n + b.reportDays, 0);
    const salesCur = sumAmount(cur);
    const prevReportDays = new Set(prev.map((s) => `${s.franchise_location_id}:${s.sale_date}`)).size;
    const avgPerBranchDay = totalReportDays ? salesCur / totalReportDays : null;

    return {
      branches,
      brands,
      weekly: weeklySeries(cur, weeks),
      salesCur,
      change: comparable && avgPerBranchDay !== null && prevReportDays ? pctChange(avgPerBranchDay, sumAmount(prev) / prevReportDays) : null,
      comparable,
      avgPerBranchDay,
      reporting,
      pending,
      pendingInLastWeek: pending.filter((s) => s.sale_date >= daysAgo(6)).length,
      totalReportDays,
    };
  }, [data, curStart, prevStart, weeks]);

  const periodLabel = `Last ${weeks} weeks`;

  return (
    <>
      <PageHeader
        title="Network analytics"
        description="Approved sales across branches and brands."
        meta={dataUpdatedAt ? <span>Updated {dateTime(new Date(dataUpdatedAt))} · Amounts in PHP · Asia/Manila</span> : undefined}
        actions={
          <Segmented
            label="Reporting period"
            value={weeksParam}
            onChange={(v) => setParams({ weeks: v }, { replace: true })}
            options={[
              { value: '4', label: '4 weeks' },
              { value: '8', label: '8 weeks' },
              { value: '12', label: '12 weeks' },
            ]}
          />
        }
      />
      <PageBody>
        {isError ? (
          <div className="rounded-lg border bg-card">
            <ErrorState title="We couldn't load network analytics." onRetry={() => refetch()} />
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Kpi
                label="Approved sales"
                period={periodLabel}
                loading={isLoading}
                value={model ? pesoWhole(model.salesCur) : '—'}
                hint={model && model.pending.length ? 'Excludes reports under review' : undefined}
              />
              <Kpi
                label="Average per branch per day"
                period={periodLabel}
                loading={isLoading}
                value={model?.avgPerBranchDay != null ? pesoWhole(model.avgPerBranchDay) : '—'}
                change={model?.comparable ? model.change : undefined}
                hint={model ? (model.comparable ? 'vs prior period' : 'No full prior period') : undefined}
              />
              <Kpi
                label="Branches reporting"
                period={periodLabel}
                loading={isLoading}
                value={model ? `${integer(model.reporting)} of ${integer(model.branches.length)}` : '—'}
              />
              <Kpi
                label="Reports awaiting review"
                period="Not yet in these figures"
                loading={isLoading}
                value={model ? integer(model.pending.length) : '—'}
                href="/financial-dashboard"
              />
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <Panel className="xl:col-span-2" title="Approved sales per week"
                description={
                  model && model.pendingInLastWeek > 0
                    ? `${periodLabel} · 7-day weeks ending today · latest week has ${plural(model.pendingInLastWeek, 'report')} still under review`
                    : `${periodLabel} · all branches · 7-day weeks ending today`
                }>
                <div className="h-[280px] px-2 pb-2 pt-4">
                  {isLoading ? (
                    <div className="h-full animate-pulse rounded bg-muted/60" />
                  ) : model && model.salesCur > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={model.weekly} margin={{ top: 4, right: 12, bottom: 0, left: 4 }} barCategoryGap="30%">
                        <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                        <XAxis dataKey="start" tickLine={false} axisLine={false} tick={axisTick} tickFormatter={(d) => date(d, { month: 'short', day: 'numeric' })} />
                        <YAxis width={64} tickLine={false} axisLine={false} tick={axisTick} tickFormatter={(v) => pesoCompact(v)} />
                        <Tooltip content={<WeekTooltip />} cursor={{ fill: 'hsl(var(--muted))', opacity: 0.6 }} />
                        <Bar dataKey="total" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <EmptyState icon={BarChart3} title="No approved sales in this period" description="Approved branch sales reports will appear here." compact />
                  )}
                </div>
              </Panel>

              <Panel title="Approved sales by brand" description={periodLabel}>
                <div className="px-2 pb-2 pt-4">
                  {isLoading ? (
                    <div className="h-[280px] animate-pulse rounded bg-muted/60" />
                  ) : model && model.brands.some((b) => b.sales > 0) ? (
                    <div className="h-[280px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={model.brands} layout="vertical" margin={{ top: 0, right: 56, bottom: 0, left: 4 }} barCategoryGap="30%">
                          <XAxis type="number" hide />
                          <YAxis type="category" dataKey="brand" width={96} tickLine={false} axisLine={false} tick={{ ...axisTick, fill: 'hsl(var(--foreground))', fontSize: 12 }} />
                          <Tooltip content={<BrandTooltip />} cursor={{ fill: 'hsl(var(--muted))', opacity: 0.6 }} />
                          <Bar dataKey="sales" fill="hsl(var(--chart-1))" radius={[0, 4, 4, 0]} maxBarSize={24} isAnimationActive={false}>
                            <LabelList dataKey="sales" position="right" formatter={(v: number) => pesoCompact(v)} style={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <EmptyState title="No approved sales in this period" compact />
                  )}
                </div>
              </Panel>
            </div>

            <Panel
              title="Branch performance"
              description={`${periodLabel} · approved reports only · sorted by sales`}
              footer={
                <span className="inline-flex items-start gap-1.5">
                  <Info className="mt-px size-3.5 shrink-0" aria-hidden="true" />
                  Reporting days counts days with an approved report. A low count can mean reports are still under review — check before following up with the branch.
                </span>
              }
            >
              {isLoading ? (
                <RowsSkeleton rows={5} />
              ) : model && model.branches.length ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Branch</TableHead>
                      <TableHead>Brand</TableHead>
                      <TableHead className="hidden lg:table-cell">City</TableHead>
                      <TableHead className="text-right">Reporting days</TableHead>
                      <TableHead className="text-right">Approved sales (₱)</TableHead>
                      <TableHead className="text-right">Avg per day (₱)</TableHead>
                      <TableHead className="text-right" title="Average per reported day compared with the prior period">Avg vs prior</TableHead>
                      <TableHead className="hidden text-right lg:table-cell">Latest report</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {model.branches.map((b) => (
                      <TableRow key={b.id}>
                        <TableCell>
                          <div className="font-medium">{b.name}</div>
                          {b.code && <div className="font-mono text-2xs text-muted-foreground">{b.code}</div>}
                        </TableCell>
                        <TableCell className="text-muted-foreground">{b.brand}</TableCell>
                        <TableCell className="hidden text-muted-foreground lg:table-cell">{b.city ?? '—'}</TableCell>
                        <TableCell className="num whitespace-nowrap text-right">
                          {integer(b.reportDays)} <span className="text-muted-foreground">of {integer(days)}</span>
                        </TableCell>
                        <TableCell className="num text-right">{b.reportDays ? peso(b.sales) : '—'}</TableCell>
                        <TableCell className="num text-right">{b.avg === null ? '—' : peso(b.avg)}</TableCell>
                        <TableCell className="num text-right text-muted-foreground">{formatPct(b.change)}</TableCell>
                        <TableCell className="num hidden whitespace-nowrap text-right text-muted-foreground lg:table-cell">{b.last ? date(b.last) : 'No reports yet'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={3} className="font-semibold">
                        Network total
                      </TableCell>
                      <TableCell className="num text-right font-semibold">{integer(model.totalReportDays)}</TableCell>
                      <TableCell className="num text-right font-semibold">{peso(model.salesCur)}</TableCell>
                      <TableCell className="num text-right font-semibold">{model.avgPerBranchDay === null ? '—' : peso(model.avgPerBranchDay)}</TableCell>
                      <TableCell className="num text-right font-semibold">{formatPct(model.change)}</TableCell>
                      <TableCell className="hidden lg:table-cell" />
                    </TableRow>
                  </TableFooter>
                </Table>
              ) : (
                <EmptyState icon={BarChart3} title="No branches yet" description="Branches you add will appear here with their sales." />
              )}
            </Panel>
          </>
        )}
      </PageBody>
    </>
  );
};

export default FranchisorAnalytics;
