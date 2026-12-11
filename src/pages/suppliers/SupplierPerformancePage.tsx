import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Gauge } from 'lucide-react';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Kpi, Panel, EmptyState, ErrorState, RowsSkeleton } from '@/components/app-shell/primitives';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { date } from '@/lib/format';
import { latestBySupplier, pct, rating, usePerformance, useSuppliers } from '@/components/suppliers/supplier-data';

const avg = (xs: (number | null)[]) => {
  const v = xs.map(Number).filter((n) => Number.isFinite(n) && n > 0);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

/** On-time bar: a quiet single-hue meter; the number beside it carries the value. */
const Meter: React.FC<{ value: number | null }> = ({ value }) => (
  <div className="flex items-center justify-end gap-3">
    <div className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-muted sm:block" aria-hidden="true">
      {value !== null && <div className="h-full rounded-full bg-[hsl(var(--chart-1))]" style={{ width: `${Math.min(100, value)}%` }} />}
    </div>
    <span className="num w-14 text-right">{pct(value)}</span>
  </div>
);

const SupplierPerformancePage: React.FC = () => {
  const perf = usePerformance();
  const suppliers = useSuppliers();
  const latest = useMemo(() => latestBySupplier(perf.data), [perf.data]);

  const rows = useMemo(
    () =>
      (suppliers.data ?? [])
        .map((s) => ({ s, p: latest.get(s.id) }))
        .sort((a, b) => Number(b.p?.on_time_delivery_rate ?? -1) - Number(a.p?.on_time_delivery_rate ?? -1)),
    [suppliers.data, latest]
  );
  const ps = [...latest.values()];
  const loading = perf.isLoading || suppliers.isLoading;
  const periodText = ps[0] ? `${date(ps[0].period_start)} – ${date(ps[0].period_end)}` : 'Latest review';

  return (
    <>
      <PageHeader
        title="Supplier performance"
        description="Delivery reliability and quality from head office reviews."
        meta={ps[0] ? <span>Review period {periodText}</span> : undefined}
      />
      <PageBody>
        <div className="grid gap-4 sm:grid-cols-3">
          <Kpi label="Average on-time delivery" period="Latest review" loading={loading} value={pct(avg(ps.map((p) => p.on_time_delivery_rate)))} />
          <Kpi label="Average quality rating" period="Latest review" loading={loading} value={rating(avg(ps.map((p) => p.quality_rating)))} />
          <Kpi label="Average overall rating" period="Latest review" loading={loading} value={rating(avg(ps.map((p) => p.overall_rating)))} />
        </div>

        <Panel title="Performance by supplier" description="Latest review per supplier · sorted by on-time delivery" footer="Ratings are recorded by head office (1–5). Use them to start a conversation with the supplier, not as an automatic decision.">
          {perf.isError || suppliers.isError ? (
            <ErrorState title="We couldn't load supplier performance." onRetry={() => { perf.refetch(); suppliers.refetch(); }} />
          ) : loading ? (
            <RowsSkeleton rows={4} />
          ) : rows.length === 0 ? (
            <EmptyState icon={Gauge} title="No suppliers yet" action={{ label: 'Add supplier', href: '/suppliers/create' }} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Supplier</TableHead>
                  <TableHead className="hidden lg:table-cell">Review period</TableHead>
                  <TableHead className="text-right">On-time delivery</TableHead>
                  <TableHead className="text-right">Quality</TableHead>
                  <TableHead className="text-right">Overall</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map(({ s, p }) => (
                  <TableRow key={s.id}>
                    <TableCell>
                      <Link to={`/suppliers/${s.id}`} className="font-medium hover:underline">
                        {s.name}
                      </Link>
                      {s.code && <div className="font-mono text-2xs text-muted-foreground">{s.code}</div>}
                    </TableCell>
                    <TableCell className="num hidden whitespace-nowrap text-muted-foreground lg:table-cell">
                      {p ? `${date(p.period_start)} – ${date(p.period_end)}` : 'Not yet reviewed'}
                    </TableCell>
                    <TableCell>
                      <Meter value={p?.on_time_delivery_rate === undefined || p?.on_time_delivery_rate === null ? null : Number(p.on_time_delivery_rate)} />
                    </TableCell>
                    <TableCell className="num whitespace-nowrap text-right">{rating(p?.quality_rating)}</TableCell>
                    <TableCell className="num whitespace-nowrap text-right font-medium">{rating(p?.overall_rating)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Panel>
      </PageBody>
    </>
  );
};

export default SupplierPerformancePage;
