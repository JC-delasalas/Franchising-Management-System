import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, FileText, Info, Receipt, Wallet } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Kpi, Panel, EmptyState, ErrorState, RowsSkeleton, Segmented } from '@/components/app-shell/primitives';
import { StatusBadge } from '@/components/app-shell/StatusBadge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { date, dateTime, integer, manilaISODate, pctChange, peso, pesoCompact, pesoWhole, plural } from '@/lib/format';

/**
 * Head-office financial overview.
 *
 * Business rules (CLAUDE.md / franchise-control-tower):
 * - Royalty and marketing fees shown here are ESTIMATES from approved sales.
 *   Nothing on this screen declares final royalty liability; Finance confirms
 *   before any billing document is issued.
 * - Fees are itemized per branch (sales basis → rate → fee). Never one opaque total.
 * - Billing documents are internal (franchisor↔franchisee), not BIR ORs / Sales Invoices.
 * - Sales reports are reviewed by a person; returning one requires a reason (audited by trigger).
 */

type Period = '30' | '60' | '90';

interface LocationRow {
  id: string;
  name: string;
  location_code: string | null;
  franchise: { name: string; royalty_rate: number | null; marketing_fee_rate: number | null } | null;
}
interface SaleRow {
  id: string;
  franchise_location_id: string;
  sale_date: string;
  total_amount: number;
  status: string;
  notes: string | null;
  created_at: string;
}
interface InvoiceRow {
  id: string;
  invoice_number: string;
  location_id: string | null;
  invoice_type: string;
  invoice_date: string;
  due_date: string | null;
  status: string;
  total_amount: number;
  paid_date: string | null;
}
interface PaymentRow {
  id: string;
  invoice_id: string;
  amount: number;
  payment_date: string;
  payment_method: string | null;
  payment_reference: string | null;
  status: string;
}

const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return manilaISODate(d);
};

const METHOD_LABEL: Record<string, string> = {
  bank_transfer: 'Bank transfer',
  gcash: 'GCash',
  maya: 'Maya',
  paymaya: 'Maya',
  cash: 'Cash deposit',
  check: 'Cheque',
  credit_card: 'Card',
};

function useFinanceData(period: number) {
  return useQuery({
    queryKey: ['finance-overview', period],
    staleTime: 60_000,
    queryFn: async () => {
      const since = daysAgo(period * 2 - 1); // current + comparison window
      const [locations, sales, invoices, payments] = await Promise.all([
        supabase.from('franchise_locations').select('id, name, location_code, franchise:franchises(name, royalty_rate, marketing_fee_rate)').order('name'),
        supabase
          .from('sales_records')
          .select('id, franchise_location_id, sale_date, total_amount, status, notes, created_at')
          .gte('sale_date', since)
          .order('sale_date', { ascending: true })
          .limit(5000),
        supabase
          .from('invoices')
          .select('id, invoice_number, location_id, invoice_type, invoice_date, due_date, status, total_amount, paid_date')
          .order('invoice_date', { ascending: false })
          .limit(200),
        supabase
          .from('payments')
          .select('id, invoice_id, amount, payment_date, payment_method, payment_reference, status')
          .order('payment_date', { ascending: false })
          .limit(200),
      ]);
      for (const r of [locations, sales, invoices, payments]) if (r.error) throw r.error;
      return {
        locations: (locations.data ?? []) as unknown as LocationRow[],
        sales: (sales.data ?? []) as SaleRow[],
        invoices: (invoices.data ?? []) as InvoiceRow[],
        payments: (payments.data ?? []) as PaymentRow[],
      };
    },
  });
}

const ChartTooltip: React.FC<{ active?: boolean; payload?: { value: number; payload: { day: string; reports: number } }[] }> = ({
  active,
  payload,
}) => {
  if (!active || !payload?.length) return null;
  const p = payload[0];
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="font-medium">{date(p.payload.day, { weekday: 'short', month: 'short', day: 'numeric' })}</p>
      <p className="num mt-0.5 text-foreground">{peso(p.value)}</p>
      <p className="text-muted-foreground">{plural(p.payload.reports, 'approved report')}</p>
    </div>
  );
};

const toCsv = (rows: (string | number)[][]) =>
  rows.map((r) => r.map((c) => (typeof c === 'string' && /[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n');

const FinancialDashboard: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const period = (['30', '60', '90'].includes(params.get('period') ?? '') ? params.get('period') : '30') as Period;
  const days = Number(period);
  const { data, isLoading, isError, refetch, dataUpdatedAt } = useFinanceData(days);
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [returning, setReturning] = useState<SaleRow | null>(null);
  const [reason, setReason] = useState('');

  const locById = useMemo(() => new Map((data?.locations ?? []).map((l) => [l.id, l])), [data?.locations]);

  const model = useMemo(() => {
    if (!data) return null;
    const curStart = daysAgo(days - 1);
    const approved = data.sales.filter((s) => s.status === 'approved');
    const inCur = (s: SaleRow) => s.sale_date >= curStart;
    const cur = approved.filter(inCur);
    const prev = approved.filter((s) => !inCur(s));
    const sum = (rows: SaleRow[]) => rows.reduce((n, r) => n + Number(r.total_amount), 0);

    // Per-branch itemization: sales basis → rate → fee.
    const byBranch = new Map<string, { sales: number; reports: number }>();
    for (const s of cur) {
      const b = byBranch.get(s.franchise_location_id) ?? { sales: 0, reports: 0 };
      b.sales += Number(s.total_amount);
      b.reports += 1;
      byBranch.set(s.franchise_location_id, b);
    }
    const branches = [...byBranch.entries()]
      .map(([id, v]) => {
        const loc = locById.get(id);
        const rr = Number(loc?.franchise?.royalty_rate ?? 0);
        const mr = Number(loc?.franchise?.marketing_fee_rate ?? 0);
        const royalty = (v.sales * rr) / 100;
        const marketing = (v.sales * mr) / 100;
        return { id, name: loc?.name ?? 'Unknown branch', code: loc?.location_code, brand: loc?.franchise?.name ?? '—', rr, mr, royalty, marketing, ...v };
      })
      .sort((a, b) => b.sales - a.sales);
    const totals = branches.reduce(
      (t, b) => ({ sales: t.sales + b.sales, royalty: t.royalty + b.royalty, marketing: t.marketing + b.marketing, reports: t.reports + b.reports }),
      { sales: 0, royalty: 0, marketing: 0, reports: 0 }
    );

    // Daily series for the current window (zero-filled so gaps are honest).
    const daily = new Map<string, { total: number; reports: number }>();
    for (let i = days - 1; i >= 0; i--) daily.set(daysAgo(i), { total: 0, reports: 0 });
    for (const s of cur) {
      const d = daily.get(s.sale_date);
      if (d) {
        d.total += Number(s.total_amount);
        d.reports += 1;
      }
    }
    const series = [...daily.entries()].map(([day, v]) => ({ day, total: Math.round(v.total * 100) / 100, reports: v.reports }));

    const pendingReview = data.sales.filter((s) => s.status === 'pending').sort((a, b) => b.sale_date.localeCompare(a.sale_date));

    const openInvoices = data.invoices.filter((i) => !['paid', 'void', 'cancelled'].includes(i.status));
    const today = manilaISODate();
    const overdue = openInvoices.filter((i) => i.due_date && i.due_date.slice(0, 10) < today);
    const completedPayments = data.payments.filter((p) => p.status === 'completed');
    const collectedCur = completedPayments.filter((p) => p.payment_date.slice(0, 10) >= curStart).reduce((n, p) => n + Number(p.amount), 0);

    return {
      salesCur: sum(cur),
      salesPrev: sum(prev),
      branches,
      totals,
      series,
      pendingReview,
      openInvoices,
      openAmount: openInvoices.reduce((n, i) => n + Number(i.total_amount), 0),
      overdue,
      collectedCur,
      payments: completedPayments,
    };
  }, [data, days, locById]);

  const review = useMutation({
    mutationFn: async ({ sale, action, note }: { sale: SaleRow; action: 'approve' | 'return'; note?: string }) => {
      const patch: Record<string, unknown> = {
        status: action === 'approve' ? 'approved' : 'rejected',
        reviewed_by: user?.id,
        reviewed_at: new Date().toISOString(),
      };
      if (action === 'return') patch.notes = [sale.notes, `Returned by head office: ${note}`].filter(Boolean).join('\n');
      const { error } = await supabase.from('sales_records').update(patch).eq('id', sale.id);
      if (error) throw error;
    },
    onSuccess: (_d, v) => {
      toast({
        title: v.action === 'approve' ? 'Sales report approved' : 'Sales report returned to branch',
        description: v.action === 'approve' ? 'It now counts toward the royalty estimate.' : 'The branch will see your note and can resubmit.',
      });
      setReturning(null);
      setReason('');
      qc.invalidateQueries({ queryKey: ['finance-overview'] });
    },
    onError: (e: Error) => toast({ title: "Couldn't update the report", description: e.message, variant: 'destructive' }),
  });

  const exportCsv = () => {
    if (!model) return;
    const rows: (string | number)[][] = [
      ['Branch', 'Brand', 'Approved reports', 'Reported sales (PHP)', 'Royalty rate %', 'Royalty est. (PHP)', 'Marketing fee rate %', 'Marketing fee est. (PHP)', 'Total est. (PHP)'],
      ...model.branches.map((b) => [b.name, b.brand, b.reports, b.sales.toFixed(2), b.rr, b.royalty.toFixed(2), b.mr, b.marketing.toFixed(2), (b.royalty + b.marketing).toFixed(2)]),
      [],
      ['Estimates only — based on approved sales reports. Final royalty is confirmed by Finance before billing.'],
    ];
    const blob = new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `royalty-estimate-last-${days}-days-${manilaISODate()}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const periodLabel = `Last ${days} days`;

  return (
    <>
      <PageHeader
        title="Financial overview"
        description="Reported sales, estimated royalties and internal billing across the network."
        meta={
          dataUpdatedAt ? (
            <span>
              Updated {dateTime(new Date(dataUpdatedAt))} · Amounts in PHP · Asia/Manila
            </span>
          ) : undefined
        }
        actions={
          <>
            <Segmented
              label="Reporting period"
              value={period}
              onChange={(v) => setParams({ period: v }, { replace: true })}
              options={[
                { value: '30', label: '30 days' },
                { value: '60', label: '60 days' },
                { value: '90', label: '90 days' },
              ]}
            />
            <Button variant="outline" size="sm" onClick={exportCsv} disabled={!model}>
              <Download aria-hidden="true" />
              Export CSV
            </Button>
          </>
        }
      />

      <PageBody>
        {isError ? (
          <div className="rounded-lg border bg-card">
            <ErrorState title="We couldn't load financial data." onRetry={() => refetch()} />
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Kpi
                label="Approved sales"
                period={periodLabel}
                loading={isLoading}
                value={model ? pesoWhole(model.salesCur) : '—'}
                change={model ? pctChange(model.salesCur, model.salesPrev) : undefined}
                hint="vs prior period"
              />
              <Kpi
                label="Est. royalty + marketing fees"
                period={periodLabel}
                loading={isLoading}
                value={model ? pesoWhole(model.totals.royalty + model.totals.marketing) : '—'}
                hint="Pending finance review"
              />
              <Kpi
                label="Open billing balance"
                period="All open documents"
                loading={isLoading}
                value={model ? pesoWhole(model.openAmount) : '—'}
                hint={model ? (model.overdue.length ? `${plural(model.overdue.length, 'document')} overdue` : 'Nothing overdue') : undefined}
              />
              <Kpi
                label="Payments received"
                period={periodLabel}
                loading={isLoading}
                value={model ? pesoWhole(model.collectedCur) : '—'}
                hint={model ? plural(model.payments.length, 'payment') + ' on record' : undefined}
              />
            </div>

            {model && model.pendingReview.length > 0 && (
              <Panel
                title="Sales reports needing review"
                description={`${plural(model.pendingReview.length, 'report')} · ${peso(model.pendingReview.reduce((n, s) => n + Number(s.total_amount), 0))} not yet counted in royalty estimates`}
              >
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Branch</TableHead>
                      <TableHead>Sales date</TableHead>
                      <TableHead>Submitted</TableHead>
                      <TableHead className="text-right">Reported sales</TableHead>
                      <TableHead className="w-[1%] text-right">
                        <span className="sr-only">Actions</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {model.pendingReview.slice(0, 8).map((s) => (
                      <TableRow key={s.id}>
                        <TableCell className="font-medium">{locById.get(s.franchise_location_id)?.name ?? '—'}</TableCell>
                        <TableCell className="num">{date(s.sale_date)}</TableCell>
                        <TableCell className="num text-muted-foreground" title={dateTime(s.created_at)}>
                          {date(s.created_at, { month: 'short', day: 'numeric' })}
                        </TableCell>
                        <TableCell className="num text-right">{peso(s.total_amount)}</TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-2">
                            <Button size="sm" variant="outline" onClick={() => setReturning(s)}>
                              Return…
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => review.mutate({ sale: s, action: 'approve' })}
                              disabled={review.isPending}
                            >
                              Approve
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Panel>
            )}

            <div className="grid gap-6 xl:grid-cols-3">
              <Panel
                className="xl:col-span-2"
                title="Approved sales per day"
                description={`${periodLabel} · all branches · approved reports only`}
              >
                <div className="h-[280px] px-2 pb-2 pt-4">
                  {isLoading ? (
                    <div className="h-full animate-pulse rounded bg-muted/60" />
                  ) : model && model.salesCur > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={model.series} margin={{ top: 4, right: 12, bottom: 0, left: 4 }}>
                        <defs>
                          <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="hsl(var(--chart-1))" stopOpacity={0.18} />
                            <stop offset="100%" stopColor="hsl(var(--chart-1))" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                        <XAxis
                          dataKey="day"
                          tickLine={false}
                          axisLine={false}
                          minTickGap={32}
                          tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                          tickFormatter={(d) => date(d, { month: 'short', day: 'numeric' })}
                        />
                        <YAxis
                          width={64}
                          tickLine={false}
                          axisLine={false}
                          tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                          tickFormatter={(v) => pesoCompact(v)}
                        />
                        <Tooltip content={<ChartTooltip />} cursor={{ stroke: 'hsl(var(--border-strong))', strokeWidth: 1 }} />
                        <Area
                          type="monotone"
                          dataKey="total"
                          stroke="hsl(var(--chart-1))"
                          strokeWidth={2}
                          fill="url(#salesFill)"
                          activeDot={{ r: 4, strokeWidth: 2, stroke: 'hsl(var(--card))' }}
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  ) : (
                    <EmptyState icon={Receipt} title="No approved sales in this period" description="Approved branch sales reports will appear here." compact />
                  )}
                </div>
              </Panel>

              <Panel title="Recent payments" description="Recorded against billing documents">
                {isLoading ? (
                  <RowsSkeleton rows={5} />
                ) : model && model.payments.length ? (
                  <ul className="divide-y">
                    {model.payments.slice(0, 6).map((p) => {
                      const inv = data?.invoices.find((i) => i.id === p.invoice_id);
                      return (
                        <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                          <div className="grid size-8 shrink-0 place-items-center rounded-md bg-success-soft text-success">
                            <Wallet className="size-4" aria-hidden="true" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{inv ? locById.get(inv.location_id ?? '')?.name ?? inv.invoice_number : 'Payment'}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {METHOD_LABEL[p.payment_method ?? ''] ?? p.payment_method ?? 'Payment'}
                              {p.payment_reference ? ` · Ref ${p.payment_reference}` : ''} · {date(p.payment_date, { month: 'short', day: 'numeric' })}
                            </p>
                          </div>
                          <p className="num text-sm font-medium">{peso(p.amount)}</p>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <EmptyState icon={Wallet} title="No payments recorded yet" compact />
                )}
              </Panel>
            </div>

            <Panel
              title="Royalty and marketing fee estimate by branch"
              description={`${periodLabel} · computed from approved sales reports at each brand's contracted rates`}
              footer={
                <span className="inline-flex items-start gap-1.5">
                  <Info className="mt-px size-3.5 shrink-0" aria-hidden="true" />
                  Estimates only. Final royalty, adjustments and any previous balance are confirmed by Finance before a billing document is issued.
                  Sales reports still under review are excluded.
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
                      <TableHead className="text-right">Reports</TableHead>
                      <TableHead className="text-right">Reported sales (₱)</TableHead>
                      <TableHead className="text-right">Royalty</TableHead>
                      <TableHead className="text-right">Marketing fee</TableHead>
                      <TableHead className="text-right">Total est. (₱)</TableHead>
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
                        <TableCell className="num text-right">{integer(b.reports)}</TableCell>
                        <TableCell className="num text-right">{peso(b.sales)}</TableCell>
                        <TableCell className="num text-right">
                          {peso(b.royalty)}
                          <div className="text-2xs text-muted-foreground">at {b.rr}%</div>
                        </TableCell>
                        <TableCell className="num text-right">
                          {peso(b.marketing)}
                          <div className="text-2xs text-muted-foreground">at {b.mr}%</div>
                        </TableCell>
                        <TableCell className="num text-right font-medium">{peso(b.royalty + b.marketing)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={2} className="font-semibold">
                        Network total
                      </TableCell>
                      <TableCell className="num text-right font-semibold">{integer(model.totals.reports)}</TableCell>
                      <TableCell className="num text-right font-semibold">{peso(model.totals.sales)}</TableCell>
                      <TableCell className="num text-right font-semibold">{peso(model.totals.royalty)}</TableCell>
                      <TableCell className="num text-right font-semibold">{peso(model.totals.marketing)}</TableCell>
                      <TableCell className="num text-right font-semibold">{peso(model.totals.royalty + model.totals.marketing)}</TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              ) : (
                <EmptyState icon={Receipt} title="No approved sales in this period" description="Once branch reports are approved, fees are estimated here." />
              )}
            </Panel>

            <Panel
              title="Billing documents"
              description="Internal franchisor ↔ franchisee billing"
              actions={
                <Button asChild variant="ghost" size="sm">
                  <Link to="/orders">View orders</Link>
                </Button>
              }
              footer="Internal billing document — for franchisor/franchisee royalty reconciliation. Not a BIR Official Receipt or Sales Invoice."
            >
              {isLoading ? (
                <RowsSkeleton rows={4} />
              ) : data && data.invoices.length ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Document no.</TableHead>
                      <TableHead>Branch</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Issued</TableHead>
                      <TableHead>Due</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Amount (₱)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.invoices.slice(0, 10).map((i) => {
                      const isOverdue = model?.overdue.some((o) => o.id === i.id);
                      return (
                        <TableRow key={i.id}>
                          <TableCell className="whitespace-nowrap font-mono text-xs">{i.invoice_number}</TableCell>
                          <TableCell>{locById.get(i.location_id ?? '')?.name ?? '—'}</TableCell>
                          <TableCell className="text-muted-foreground">{i.invoice_type === 'order' ? 'Supply order' : i.invoice_type === 'royalty' ? 'Royalty' : i.invoice_type}</TableCell>
                          <TableCell className="num whitespace-nowrap">{date(i.invoice_date)}</TableCell>
                          <TableCell className="num whitespace-nowrap">{date(i.due_date)}</TableCell>
                          <TableCell>
                            <StatusBadge status={isOverdue ? 'overdue' : i.status} />
                          </TableCell>
                          <TableCell className="num text-right">{peso(i.total_amount)}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              ) : (
                <EmptyState icon={FileText} title="No billing documents yet" />
              )}
            </Panel>
          </>
        )}
      </PageBody>

      <Dialog open={!!returning} onOpenChange={(o) => !o && setReturning(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Return sales report to branch</DialogTitle>
            <DialogDescription>
              {returning &&
                `${locById.get(returning.franchise_location_id)?.name ?? 'Branch'} · ${date(returning.sale_date)} · ${peso(returning.total_amount)}. `}
              The branch sees your note and can correct and resubmit. This is recorded in the audit log.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="return-reason">What needs to be corrected?</Label>
            <Textarea
              id="return-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Please attach the Z-reading for this day."
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReturning(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => returning && review.mutate({ sale: returning, action: 'return', note: reason.trim() })}
              disabled={!reason.trim() || review.isPending}
            >
              {review.isPending ? 'Returning…' : 'Return report'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default FinancialDashboard;
