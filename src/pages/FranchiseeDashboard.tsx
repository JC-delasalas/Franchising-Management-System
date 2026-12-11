import React, { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Bell, CheckCircle2, Clock3, GraduationCap, LifeBuoy, PackageSearch, Receipt, RotateCcw, Store } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Kpi, Panel, EmptyState, ErrorState, RowsSkeleton } from '@/components/app-shell/primitives';
import { StatusBadge } from '@/components/app-shell/StatusBadge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { date, dateTime, integer, manilaISODate, pctChange, peso, pesoWhole, relative } from '@/lib/format';

/**
 * Franchisee home. Simple by design (CLAUDE.md): one branch at a time,
 * today's task first, then a few numbers and what's in flight.
 * RLS guarantees only the owner's branches are ever returned.
 */

interface Branch { id: string; name: string; status: string; franchise: { name: string; royalty_rate: number | null; marketing_fee_rate: number | null } | null }
interface Sale { id: string; sale_date: string; total_amount: number; status: string; notes: string | null; created_at: string }
interface Order { id: string; order_number: string; status: string; total_amount: number; created_at: string }
interface Note { id: string; title: string; message: string | null; created_at: string; is_read: boolean }

const greeting = () => {
  const h = Number(new Intl.DateTimeFormat('en-PH', { hour: 'numeric', hour12: false, timeZone: 'Asia/Manila' }).format(new Date()));
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

const firstOfMonth = (offset = 0) => {
  const today = manilaISODate();
  const [y, mo] = today.split('-').map(Number);
  const d = new Date(Date.UTC(y, mo - 1 + offset, 1));
  return d.toISOString().slice(0, 10);
};

const QUICK_LINKS = [
  { title: 'Order supplies', description: 'Browse the approved catalog', href: '/product-catalog', icon: Store },
  { title: 'Quick reorder', description: 'Repeat a usual order', href: '/franchisee/inventory-order', icon: RotateCcw },
  { title: 'Training', description: 'Guides and SOPs', href: '/franchisee-training', icon: GraduationCap },
  { title: 'Ask head office', description: 'Open a support request', href: '/franchisee/support-requests', icon: LifeBuoy },
];

const FranchiseeDashboard: React.FC = () => {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();

  const branchesQ = useQuery({
    queryKey: ['my-branches', user?.id],
    enabled: !!user?.id,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('franchise_locations')
        .select('id, name, status, franchise:franchises(name, royalty_rate, marketing_fee_rate)')
        .eq('franchisee_id', user!.id)
        .order('name');
      if (error) throw error;
      return (data ?? []) as unknown as Branch[];
    },
  });

  const branches = branchesQ.data ?? [];
  const primaryId = (user?.metadata as { primary_location_id?: string } | undefined)?.primary_location_id;
  const branchId =
    branches.find((b) => b.id === params.get('branch'))?.id ?? branches.find((b) => b.id === primaryId)?.id ?? branches[0]?.id;
  const branch = branches.find((b) => b.id === branchId);

  const dataQ = useQuery({
    queryKey: ['branch-home', branchId],
    enabled: !!branchId,
    staleTime: 60_000,
    queryFn: async () => {
      const [sales, orders, notes] = await Promise.all([
        supabase
          .from('sales_records')
          .select('id, sale_date, total_amount, status, notes, created_at')
          .eq('franchise_location_id', branchId!)
          .gte('sale_date', firstOfMonth(-1))
          .order('sale_date', { ascending: false }),
        supabase
          .from('orders')
          .select('id, order_number, status, total_amount, created_at')
          .eq('franchise_location_id', branchId!)
          .order('created_at', { ascending: false })
          .limit(5),
        supabase
          .from('notifications')
          .select('id, title, message, created_at, is_read')
          .eq('recipient_id', user!.id)
          .order('created_at', { ascending: false })
          .limit(4),
      ]);
      for (const r of [sales, orders, notes]) if (r.error) throw r.error;
      return { sales: (sales.data ?? []) as Sale[], orders: (orders.data ?? []) as Order[], notes: (notes.data ?? []) as Note[] };
    },
  });

  const m = useMemo(() => {
    const d = dataQ.data;
    if (!d) return null;
    const today = manilaISODate();
    const monthStart = firstOfMonth(0);
    const dayOfMonth = Number(today.slice(8, 10));
    // Compare month-to-date against the same number of days last month (fair comparison).
    const prevStart = firstOfMonth(-1);
    const prevCutoff = `${prevStart.slice(0, 8)}${String(dayOfMonth).padStart(2, '0')}`;
    const counted = d.sales.filter((s) => s.status !== 'rejected');
    const sum = (rows: Sale[]) => rows.reduce((n, r) => n + Number(r.total_amount), 0);
    const mtdRows = counted.filter((s) => s.sale_date >= monthStart);
    const mtd = sum(mtdRows);
    const prevMtd = sum(counted.filter((s) => s.sale_date >= prevStart && s.sale_date <= prevCutoff));
    const approvedMtd = sum(mtdRows.filter((s) => s.status === 'approved'));
    const rr = Number(branch?.franchise?.royalty_rate ?? 0);
    const mr = Number(branch?.franchise?.marketing_fee_rate ?? 0);
    const todayReport = d.sales.find((s) => s.sale_date === today);
    const openOrders = d.orders.filter((o) => ['pending_approval', 'approved', 'processing', 'shipped'].includes(o.status));
    return {
      todayReport,
      mtd,
      change: pctChange(mtd, prevMtd),
      reportsMtd: mtdRows.length,
      feesEst: (approvedMtd * (rr + mr)) / 100,
      rr,
      mr,
      openOrders,
      returned: d.sales.filter((s) => s.status === 'rejected'),
    };
  }, [dataQ.data, branch]);

  const firstName = (user?.full_name ?? '').split(' ')[0];
  const loading = branchesQ.isLoading || dataQ.isLoading;

  if (!branchesQ.isLoading && branches.length === 0) {
    return (
      <>
        <PageHeader title={firstName ? `${greeting()}, ${firstName}` : 'Welcome'} />
        <PageBody>
          <div className="rounded-lg border bg-card">
            <EmptyState
              icon={Store}
              title="No branch is linked to your account yet"
              description="Once head office links your branch, your sales reports and orders will appear here."
              action={{ label: 'Contact head office', href: '/franchisee/support-requests' }}
            />
          </div>
        </PageBody>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={firstName ? `${greeting()}, ${firstName}` : 'Branch home'}
        description={branch ? `${branch.name}${branch.franchise ? ` · ${branch.franchise.name}` : ''}` : 'Loading your branch…'}
        actions={
          <>
            {branches.length > 1 && (
              <Select value={branchId} onValueChange={(v) => setParams({ branch: v }, { replace: true })}>
                <SelectTrigger className="h-9 w-full sm:w-[300px]" aria-label="Branch">
                  <SelectValue placeholder="Select branch" />
                </SelectTrigger>
                <SelectContent>
                  {branches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Button asChild size="sm">
              <Link to="/franchisee/sales-upload">
                <Receipt aria-hidden="true" />
                Submit sales report
              </Link>
            </Button>
          </>
        }
      />
      <PageBody>
        {dataQ.isError ? (
          <div className="rounded-lg border bg-card">
            <ErrorState onRetry={() => dataQ.refetch()} />
          </div>
        ) : (
          <>
            {/* Today's task — the one thing a branch must do daily. */}
            {m && (
              <div
                role="status"
                className={cn(
                  'flex flex-col gap-3 rounded-lg border px-4 py-3 sm:flex-row sm:items-center',
                  m.todayReport ? 'border-success/25 bg-success-soft' : 'border-warning/25 bg-warning-soft'
                )}
              >
                {m.todayReport ? (
                  <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden="true" />
                ) : (
                  <Clock3 className="size-5 shrink-0 text-warning" aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">
                    {m.todayReport ? "Today's sales report is submitted" : "Today's sales report is still to be submitted"}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {m.todayReport
                      ? `${peso(m.todayReport.total_amount)} · ${m.todayReport.status === 'approved' ? 'approved by head office' : 'head office will review it'}`
                      : 'Please submit it before closing so head office has the full day.'}
                  </p>
                </div>
                {!m.todayReport && (
                  <Button asChild size="sm" className="shrink-0">
                    <Link to="/franchisee/sales-upload">Submit now</Link>
                  </Button>
                )}
              </div>
            )}

            {m && m.returned.length > 0 && (
              <div role="status" className="rounded-lg border border-destructive/20 bg-danger-soft px-4 py-3">
                <p className="text-sm font-medium">
                  {m.returned.length === 1 ? '1 sales report was returned with a note' : `${m.returned.length} sales reports were returned with a note`}
                </p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {m.returned[0].notes?.split('\n').pop() ?? 'Head office asked for a correction.'} Please review and resubmit.
                </p>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-3">
              <Kpi
                label="Sales this month"
                loading={loading}
                value={m ? pesoWhole(m.mtd) : '—'}
                change={m?.change}
                hint="vs same days last month"
              />
              <Kpi
                label="Reports submitted"
                loading={loading}
                value={m ? integer(m.reportsMtd) : '—'}
                hint="This month"
              />
              <Kpi
                label="Est. royalty + marketing fee"
                loading={loading}
                value={m ? pesoWhole(m.feesEst) : '—'}
                hint={m ? `This month · ${m.rr}% + ${m.mr}% · estimate` : undefined}
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-5">
              <Panel
                className="lg:col-span-3"
                title="Recent sales reports"
                actions={
                  <Button asChild variant="ghost" size="sm">
                    <Link to="/franchisee/sales-upload">
                      All reports <ArrowRight aria-hidden="true" />
                    </Link>
                  </Button>
                }
              >
                {loading ? (
                  <RowsSkeleton rows={6} />
                ) : dataQ.data?.sales.length ? (
                  <ul className="divide-y">
                    {dataQ.data.sales.slice(0, 7).map((s) => (
                      <li key={s.id} className="flex items-center gap-4 px-4 py-2.5">
                        <div className="w-24 shrink-0 text-sm">{date(s.sale_date, { weekday: 'short', month: 'short', day: 'numeric' })}</div>
                        <div className="min-w-0 flex-1">
                          {/* Franchisee-facing wording: their report is with head office, not "needing" anything from them. */}
                          <StatusBadge status={s.status} label={s.status === 'pending' ? 'In review' : undefined} />
                        </div>
                        <div className="num text-right text-sm font-medium">{peso(s.total_amount)}</div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState
                    icon={Receipt}
                    title="No sales reports yet"
                    description="Submit your first daily sales report to start tracking performance."
                    action={{ label: 'Submit sales report', href: '/franchisee/sales-upload' }}
                    compact
                  />
                )}
              </Panel>

              <div className="min-w-0 space-y-6 lg:col-span-2">
                <Panel
                  title="My supply orders"
                  description={m ? `${integer(m.openOrders.length)} in progress` : undefined}
                  actions={
                    <Button asChild variant="ghost" size="sm">
                      <Link to="/orders">
                        All orders <ArrowRight aria-hidden="true" />
                      </Link>
                    </Button>
                  }
                >
                  {loading ? (
                    <RowsSkeleton rows={4} />
                  ) : dataQ.data?.orders.length ? (
                    <ul className="divide-y">
                      {dataQ.data.orders.map((o) => (
                        <li key={o.id}>
                          <Link to={`/orders/${o.id}`} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/40">
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-mono text-xs font-medium">{o.order_number}</p>
                              <p className="text-xs text-muted-foreground" title={dateTime(o.created_at)}>
                                {relative(o.created_at)}
                              </p>
                            </div>
                            <StatusBadge status={o.status} />
                            <span className="num w-24 text-right text-sm">{peso(o.total_amount)}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <EmptyState icon={PackageSearch} title="No orders yet" action={{ label: 'Browse catalog', href: '/product-catalog' }} compact />
                  )}
                </Panel>

                <Panel title="Updates from head office">
                  {loading ? (
                    <RowsSkeleton rows={3} />
                  ) : dataQ.data?.notes.length ? (
                    <ul className="divide-y">
                      {dataQ.data.notes.map((n) => (
                        <li key={n.id} className="flex gap-3 px-4 py-2.5">
                          <Bell className={cn('mt-0.5 size-4 shrink-0', n.is_read ? 'text-muted-foreground' : 'text-primary')} aria-hidden="true" />
                          <div className="min-w-0">
                            <p className={cn('truncate text-sm', !n.is_read && 'font-medium')}>{n.title}</p>
                            <p className="text-xs text-muted-foreground">{relative(n.created_at)}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <EmptyState icon={Bell} title="You're all caught up" compact />
                  )}
                </Panel>
              </div>
            </div>

            <section aria-labelledby="quick-links">
              <h2 id="quick-links" className="mb-3 text-sm font-semibold">
                Shortcuts
              </h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {QUICK_LINKS.map((q) => (
                  <Link
                    key={q.href}
                    to={q.href}
                    className="group flex items-center gap-3 rounded-lg border bg-card px-4 py-3 shadow-xs transition-colors hover:border-border-strong"
                  >
                    <q.icon className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{q.title}</p>
                      <p className="truncate text-xs text-muted-foreground">{q.description}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          </>
        )}
      </PageBody>
    </>
  );
};

export default FranchiseeDashboard;
