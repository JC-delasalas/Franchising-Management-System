import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRight, ClipboardCheck, FileSearch, Inbox, Receipt, UserPlus } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Kpi, Panel, EmptyState, ErrorState, RowsSkeleton } from '@/components/app-shell/primitives';
import { StatusBadge } from '@/components/app-shell/StatusBadge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { date, dateTime, formatPct, integer, manilaISODate, pctChange, peso, pesoCompact, pesoWhole, plural, relative } from '@/lib/format';

/**
 * Head-office overview. Answers, in order:
 *  1. What needs me today?   (approvals, sales reviews, applications)
 *  2. How is the network doing?  (sales trend, branch table)
 *  3. What just happened?    (recent orders)
 * All figures come from live tables; RLS already scopes to the franchisor's network.
 */

interface Loc { id: string; name: string; location_code: string | null; status: string; city: string | null; franchise: { name: string } | null }
interface Sale { franchise_location_id: string; sale_date: string; total_amount: number; status: string }
interface Order { id: string; order_number: string; status: string; total_amount: number; created_at: string; franchise_location_id: string | null }
interface Application {
  id: string;
  application_number: string | null;
  applicant_name: string | null;
  overall_status: string | null;
  status: string | null;
  submitted_at: string | null;
  created_at: string;
  franchise: { name: string } | null;
  package: { name: string } | null;
}

const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return manilaISODate(d);
};

const greeting = () => {
  const h = Number(new Intl.DateTimeFormat('en-PH', { hour: 'numeric', hour12: false, timeZone: 'Asia/Manila' }).format(new Date()));
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

function useOverview() {
  return useQuery({
    queryKey: ['franchisor-overview'],
    staleTime: 60_000,
    refetchInterval: 120_000,
    queryFn: async () => {
      const since = daysAgo(84 - 1); // 12 full weeks
      const [locs, sales, orders, apps] = await Promise.all([
        supabase.from('franchise_locations').select('id, name, location_code, status, city, franchise:franchises(name)').order('name'),
        supabase.from('sales_records').select('franchise_location_id, sale_date, total_amount, status').gte('sale_date', since).limit(5000),
        supabase
          .from('orders')
          .select('id, order_number, status, total_amount, created_at, franchise_location_id')
          .order('created_at', { ascending: false })
          .limit(100),
        supabase
          .from('franchise_applications')
          .select('id, application_number, applicant_name, overall_status, status, submitted_at, created_at, franchise:franchises(name), package:franchise_packages(name)')
          .order('created_at', { ascending: false })
          .limit(20),
      ]);
      for (const r of [locs, sales, orders, apps]) if (r.error) throw r.error;
      return {
        locs: (locs.data ?? []) as unknown as Loc[],
        sales: (sales.data ?? []) as Sale[],
        orders: (orders.data ?? []) as Order[],
        apps: (apps.data ?? []) as unknown as Application[],
      };
    },
  });
}

const WeekTooltip: React.FC<{ active?: boolean; payload?: { value: number; payload: { label: string } }[] }> = ({ active, payload }) =>
  active && payload?.length ? (
    <div className="rounded-md border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="font-medium">Week of {payload[0].payload.label}</p>
      <p className="num mt-0.5">{peso(payload[0].value)}</p>
    </div>
  ) : null;

const AttentionRow: React.FC<{
  icon: React.ElementType;
  title: string;
  detail: string;
  count: number;
  href: string;
  cta: string;
}> = ({ icon: Icon, title, detail, count, href, cta }) => (
  <li className="flex items-center gap-3 px-4 py-3">
    <div
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-md',
        count > 0 ? 'bg-warning-soft text-warning' : 'bg-muted text-muted-foreground'
      )}
    >
      <Icon className="size-4" aria-hidden="true" />
    </div>
    <div className="min-w-0 flex-1">
      <p className="text-sm font-medium">
        <span className="num">{integer(count)}</span> {title}
      </p>
      <p className="truncate text-xs text-muted-foreground">{detail}</p>
    </div>
    <Button asChild size="sm" variant={count > 0 ? 'default' : 'ghost'}>
      <Link to={href}>{cta}</Link>
    </Button>
  </li>
);

const FranchisorDashboard: React.FC = () => {
  const { user } = useAuth();
  const { data, isLoading, isError, refetch, dataUpdatedAt } = useOverview();

  const m = useMemo(() => {
    if (!data) return null;
    const locName = new Map(data.locs.map((l) => [l.id, l]));
    const approved = data.sales.filter((s) => s.status === 'approved');
    const cur30 = daysAgo(29);
    const prev30 = daysAgo(59);
    const sum = (rows: Sale[]) => rows.reduce((n, r) => n + Number(r.total_amount), 0);
    const salesCur = sum(approved.filter((s) => s.sale_date >= cur30));
    const salesPrev = sum(approved.filter((s) => s.sale_date >= prev30 && s.sale_date < cur30));

    // Weekly buckets (Mon-start) for the last 12 weeks.
    const weeks: { key: string; label: string; total: number }[] = [];
    for (let w = 11; w >= 0; w--) {
      const end = new Date();
      end.setDate(end.getDate() - w * 7);
      const start = new Date(end);
      start.setDate(start.getDate() - 6);
      weeks.push({ key: manilaISODate(start), label: date(start, { month: 'short', day: 'numeric' }), total: 0 });
    }
    for (const s of approved) {
      for (let i = weeks.length - 1; i >= 0; i--) {
        if (s.sale_date >= weeks[i].key) {
          weeks[i].total += Number(s.total_amount);
          break;
        }
      }
    }

    const branches = data.locs.map((l) => {
      const mine = approved.filter((s) => s.franchise_location_id === l.id);
      const cur = sum(mine.filter((s) => s.sale_date >= cur30));
      const prev = sum(mine.filter((s) => s.sale_date >= prev30 && s.sale_date < cur30));
      const last = data.sales.filter((s) => s.franchise_location_id === l.id).reduce<string | null>((d, s) => (!d || s.sale_date > d ? s.sale_date : d), null);
      const openOrders = data.orders.filter((o) => o.franchise_location_id === l.id && ['pending_approval', 'approved', 'processing', 'shipped'].includes(o.status)).length;
      return { ...l, cur, change: pctChange(cur, prev), last, openOrders };
    }).sort((a, b) => b.cur - a.cur);

    const pendingOrders = data.orders.filter((o) => o.status === 'pending_approval').sort((a, b) => a.created_at.localeCompare(b.created_at));
    const pendingSales = data.sales.filter((s) => s.status === 'pending');
    const openApps = data.apps.filter((a) => !['approved', 'rejected', 'withdrawn'].includes((a.overall_status ?? a.status ?? '').toLowerCase()));
    const activeBranches = data.locs.filter((l) => l.status === 'active' || l.status === 'open').length;
    const operating = data.locs.filter((l) => l.status === 'active' || l.status === 'open');
    const today = manilaISODate();
    const reportedToday = new Set(data.sales.filter((s) => s.sale_date === today).map((s) => s.franchise_location_id));

    return {
      locName,
      salesCur,
      salesPrev,
      weeks,
      branches,
      pendingOrders,
      pendingOrdersValue: pendingOrders.reduce((n, o) => n + Number(o.total_amount), 0),
      pendingSales,
      openApps,
      activeBranches,
      // Only operating branches are expected to report daily.
      missingToday: operating.filter((l) => !reportedToday.has(l.id)).length,
    };
  }, [data]);

  const firstName = (user?.full_name ?? '').split(' ')[0];

  return (
    <>
      <PageHeader
        title={firstName ? `${greeting()}, ${firstName}` : 'Network overview'}
        description="Here's what needs head office today and how the network is performing."
        meta={dataUpdatedAt ? <span>Updated {dateTime(new Date(dataUpdatedAt))} · Amounts in PHP</span> : undefined}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link to="/financial-dashboard">Financial overview</Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/order-approvals">
                Review approvals
                {m && m.pendingOrders.length > 0 && (
                  <span className="num rounded bg-white/20 px-1.5 text-xs">{m.pendingOrders.length}</span>
                )}
              </Link>
            </Button>
          </>
        }
      />
      <PageBody>
        {isError ? (
          <div className="rounded-lg border bg-card">
            <ErrorState title="We couldn't load the network overview." onRetry={() => refetch()} />
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Kpi
                label="Approved network sales"
                loading={isLoading}
                value={m ? pesoWhole(m.salesCur) : '—'}
                change={m ? pctChange(m.salesCur, m.salesPrev) : undefined}
                period="Last 30 days"
                hint="vs prior 30"
                href="/financial-dashboard"
              />
              <Kpi
                label="Operating branches"
                loading={isLoading}
                value={m ? integer(m.activeBranches) : '—'}
                hint={m ? (m.missingToday ? `${plural(m.missingToday, 'branch', 'branches')} yet to report today` : 'All reported today') : undefined}
              />
              <Kpi
                label="Orders awaiting approval"
                loading={isLoading}
                value={m ? integer(m.pendingOrders.length) : '—'}
                hint={m ? `${peso(m.pendingOrdersValue)} total` : undefined}
                href="/order-approvals"
              />
              <Kpi
                label="Franchise applications"
                loading={isLoading}
                value={m ? integer(m.openApps.length) : '—'}
                hint="In progress"
              />
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <Panel title="Needs your attention" description="Items waiting on head office">
                {isLoading || !m ? (
                  <RowsSkeleton rows={3} />
                ) : (
                  <ul className="divide-y">
                    <AttentionRow
                      icon={ClipboardCheck}
                      count={m.pendingOrders.length}
                      title={m.pendingOrders.length === 1 ? 'supply order to approve' : 'supply orders to approve'}
                      detail={m.pendingOrders[0] ? `Oldest waiting since ${relative(m.pendingOrders[0].created_at)}` : 'Queue is clear'}
                      href="/order-approvals"
                      cta="Review"
                    />
                    <AttentionRow
                      icon={Receipt}
                      count={m.pendingSales.length}
                      title={m.pendingSales.length === 1 ? 'sales report to review' : 'sales reports to review'}
                      detail="Not counted in royalty estimates until reviewed"
                      href="/financial-dashboard"
                      cta="Review"
                    />
                    <AttentionRow
                      icon={UserPlus}
                      count={m.openApps.length}
                      title={m.openApps.length === 1 ? 'franchise application in progress' : 'franchise applications in progress'}
                      detail="See the list below"
                      href="#applications"
                      cta="View"
                    />
                  </ul>
                )}
              </Panel>

              <Panel className="xl:col-span-2" title="Approved network sales by week" description="Last 12 weeks · all brands · approved reports only">
                <div className="h-[244px] px-2 pb-2 pt-4">
                  {isLoading || !m ? (
                    <div className="h-full animate-pulse rounded bg-muted/60" />
                  ) : m.weeks.some((w) => w.total > 0) ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={m.weeks} margin={{ top: 4, right: 12, bottom: 0, left: 4 }} barCategoryGap="28%">
                        <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
                        <YAxis width={64} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} tickFormatter={(v) => pesoCompact(v)} />
                        <Tooltip content={<WeekTooltip />} cursor={{ fill: 'hsl(var(--muted))' }} />
                        <Bar dataKey="total" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <EmptyState icon={Receipt} title="No approved sales yet" compact />
                  )}
                </div>
              </Panel>
            </div>

            <Panel
              title="Branch performance"
              description="Approved sales, last 30 days vs the 30 days before"
              actions={
                <Button asChild variant="ghost" size="sm">
                  <Link to="/franchisor-analytics">
                    Network analytics <ArrowRight aria-hidden="true" />
                  </Link>
                </Button>
              }
            >
              {isLoading || !m ? (
                <RowsSkeleton rows={5} />
              ) : m.branches.length ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Branch</TableHead>
                      <TableHead>Brand</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Last report</TableHead>
                      <TableHead className="text-right">Open orders</TableHead>
                      <TableHead className="text-right">Sales, 30 days (₱)</TableHead>
                      <TableHead className="text-right">Change</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {m.branches.map((b) => (
                      <TableRow key={b.id}>
                        <TableCell>
                          <div className="font-medium">{b.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {[b.location_code, b.city].filter(Boolean).join(' · ')}
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground">{b.franchise?.name ?? '—'}</TableCell>
                        <TableCell>
                          <StatusBadge status={b.status} />
                        </TableCell>
                        <TableCell className="num whitespace-nowrap">{b.last ? date(b.last, { month: 'short', day: 'numeric' }) : '—'}</TableCell>
                        <TableCell className="num text-right">{integer(b.openOrders)}</TableCell>
                        <TableCell className="num text-right font-medium">{peso(b.cur)}</TableCell>
                        <TableCell
                          className={cn(
                            'num text-right',
                            b.change === null ? 'text-muted-foreground' : b.change >= 0 ? 'text-success' : 'text-destructive'
                          )}
                        >
                          {formatPct(b.change)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <EmptyState icon={Inbox} title="No branches yet" description="Branches appear here once a franchise application is approved." />
              )}
            </Panel>

            <div className="grid gap-6 xl:grid-cols-2">
              <Panel
                title="Recent supply orders"
                actions={
                  <Button asChild variant="ghost" size="sm">
                    <Link to="/orders">
                      All orders <ArrowRight aria-hidden="true" />
                    </Link>
                  </Button>
                }
              >
                {isLoading || !m || !data ? (
                  <RowsSkeleton rows={5} />
                ) : data.orders.length ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Order</TableHead>
                        <TableHead>Branch</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Amount (₱)</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.orders.slice(0, 6).map((o) => (
                        <TableRow key={o.id}>
                          <TableCell>
                            <Link to={`/orders/${o.id}`} className="whitespace-nowrap font-mono text-xs font-medium text-primary hover:underline">
                              {o.order_number}
                            </Link>
                            <div className="whitespace-nowrap text-xs text-muted-foreground" title={dateTime(o.created_at)}>
                              {relative(o.created_at)}
                            </div>
                          </TableCell>
                          <TableCell className="max-w-[160px] truncate" title={m.locName.get(o.franchise_location_id ?? '')?.name}>{m.locName.get(o.franchise_location_id ?? '')?.name ?? '—'}</TableCell>
                          <TableCell>
                            <StatusBadge status={o.status} />
                          </TableCell>
                          <TableCell className="num text-right">{peso(o.total_amount)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <EmptyState icon={Inbox} title="No orders yet" />
                )}
              </Panel>

              <div id="applications" className="min-w-0 scroll-mt-20">
                <Panel title="Franchise applications" description="Most recent first">
                  {isLoading || !data ? (
                    <RowsSkeleton rows={4} />
                  ) : data.apps.length ? (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Applicant</TableHead>
                          <TableHead>Brand · package</TableHead>
                          <TableHead>Submitted</TableHead>
                          <TableHead>Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {data.apps.slice(0, 6).map((a) => (
                          <TableRow key={a.id}>
                            <TableCell>
                              <div className="font-medium">{a.applicant_name ?? 'Applicant'}</div>
                              {a.application_number && <div className="font-mono text-2xs text-muted-foreground">{a.application_number}</div>}
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {[a.franchise?.name, a.package?.name].filter(Boolean).join(' · ') || '—'}
                            </TableCell>
                            <TableCell className="num whitespace-nowrap">{date(a.submitted_at ?? a.created_at, { month: 'short', day: 'numeric' })}</TableCell>
                            <TableCell>
                              <StatusBadge status={a.overall_status === 'in_review' ? 'under_review' : a.overall_status ?? a.status} />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  ) : (
                    <EmptyState icon={FileSearch} title="No applications yet" description="New applications from the public site appear here." />
                  )}
                </Panel>
              </div>
            </div>
          </>
        )}
      </PageBody>
    </>
  );
};

export default FranchisorDashboard;
