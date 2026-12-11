import React, { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { PackageSearch, Search } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Panel, EmptyState, ErrorState, RowsSkeleton, Segmented } from '@/components/app-shell/primitives';
import { StatusBadge } from '@/components/app-shell/StatusBadge';
import { useIsHeadOffice } from '@/components/orders/OrderLineItems';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { date, dateTime, integer, peso, plural, relative } from '@/lib/format';

/**
 * Supply orders list, shared by head office (all branches) and franchisees (their branches).
 * Scope is enforced by RLS on `orders` (can_access_location), not by this query.
 * Filter + search live in the URL so a filtered view can be shared or bookmarked.
 */

interface OrderRow {
  id: string;
  order_number: string;
  status: string;
  priority: string | null;
  total_amount: number;
  created_at: string;
  updated_at: string;
  rejection_reason: string | null;
  tracking_number: string | null;
  franchise_locations: { name: string | null; city: string | null } | null;
  user_profiles: { full_name: string | null } | null;
  order_items: { id: string }[] | null;
}

type Group = 'all' | 'awaiting' | 'in_progress' | 'delivered' | 'closed';
const GROUPS: Record<Exclude<Group, 'all'>, string[]> = {
  awaiting: ['pending_approval', 'draft'],
  in_progress: ['approved', 'processing', 'shipped'],
  delivered: ['delivered'],
  closed: ['rejected', 'cancelled'],
};
const inGroup = (status: string, g: Group) => g === 'all' || GROUPS[g].includes(status);

const OrdersList: React.FC = () => {
  const headOffice = useIsHeadOffice();
  const [params, setParams] = useSearchParams();
  const group = (Object.keys(GROUPS).includes(params.get('status') ?? '') ? params.get('status') : 'all') as Group;
  const q = params.get('q') ?? '';

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (!value || value === 'all') next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  const { data: orders = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['orders-list'],
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('orders')
        .select(
          'id, order_number, status, priority, total_amount, created_at, updated_at, rejection_reason, tracking_number, franchise_locations(name, city), user_profiles(full_name), order_items(id)'
        )
        .order('created_at', { ascending: false })
        .limit(500);
      if (error) throw error;
      return (data ?? []) as unknown as OrderRow[];
    },
  });

  const counts = useMemo(() => {
    const c: Record<Group, number> = { all: orders.length, awaiting: 0, in_progress: 0, delivered: 0, closed: 0 };
    for (const o of orders) for (const g of Object.keys(GROUPS) as Exclude<Group, 'all'>[]) if (inGroup(o.status, g)) c[g]++;
    return c;
  }, [orders]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return orders.filter(
      (o) =>
        inGroup(o.status, group) &&
        (!needle ||
          o.order_number.toLowerCase().includes(needle) ||
          (o.franchise_locations?.name ?? '').toLowerCase().includes(needle) ||
          (o.user_profiles?.full_name ?? '').toLowerCase().includes(needle))
    );
  }, [orders, group, q]);
  const filteredTotal = filtered.reduce((s, o) => s + (Number(o.total_amount) || 0), 0);
  const hasFilters = group !== 'all' || !!q;

  const withCount = (label: string, n: number) => (isLoading ? label : `${label} ${integer(n)}`);

  return (
    <>
      <PageHeader
        title={headOffice ? 'Orders' : 'My orders'}
        description={
          headOffice
            ? 'Supply orders from every branch, from approval to delivery.'
            : 'Supply orders for your branches. Track approval and delivery here.'
        }
        actions={
          headOffice ? (
            counts.awaiting > 0 ? (
              <Button size="sm" asChild>
                <Link to="/order-approvals">Review {plural(counts.awaiting, 'order')} awaiting approval</Link>
              </Button>
            ) : undefined
          ) : (
            <Button size="sm" asChild>
              <Link to="/product-catalog">Place an order</Link>
            </Button>
          )
        }
      />
      <PageBody>
        <Panel
          title="All orders"
          description={headOffice ? 'Newest first · all branches · amounts in PHP' : 'Newest first · amounts in PHP'}
          bodyClassName="p-0"
        >
          <div className="flex flex-col gap-3 border-b px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
            <Segmented
              label="Filter by status"
              value={group}
              onChange={(v) => setParam('status', v)}
              options={[
                { value: 'all', label: withCount('All', counts.all) },
                { value: 'awaiting', label: withCount('Awaiting approval', counts.awaiting) },
                { value: 'in_progress', label: withCount('In progress', counts.in_progress) },
                { value: 'delivered', label: withCount('Delivered', counts.delivered) },
                { value: 'closed', label: withCount('Returned or cancelled', counts.closed) },
              ]}
            />
            <div className="relative w-full lg:w-72">
              <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                type="search"
                aria-label="Search orders"
                placeholder={headOffice ? 'Order number, branch or name' : 'Order number or branch'}
                value={q}
                onChange={(e) => setParam('q', e.target.value)}
                className="h-8 pl-8 text-sm"
              />
            </div>
          </div>

          {isLoading ? (
            <RowsSkeleton rows={6} />
          ) : isError ? (
            <ErrorState title="We couldn't load orders." onRetry={() => refetch()} />
          ) : orders.length === 0 ? (
            <EmptyState
              icon={PackageSearch}
              title="No orders yet"
              description={
                headOffice
                  ? 'Supply orders placed by branches will appear here.'
                  : 'Orders you place for your branches will appear here with their approval and delivery status.'
              }
              action={headOffice ? undefined : { label: 'Place an order', href: '/product-catalog' }}
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              compact
              title="No orders match these filters"
              description="Try a different status or search term."
              action={{ label: 'Clear filters', onClick: () => setParams({}, { replace: true }) }}
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Order</TableHead>
                  <TableHead>Branch</TableHead>
                  <TableHead>Placed</TableHead>
                  <TableHead className="text-right">Items</TableHead>
                  <TableHead className="text-right">Amount (₱)</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden lg:table-cell">Last update</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell className="whitespace-nowrap">
                      <Link
                        to={`/orders/${o.id}`}
                        className="font-mono text-xs font-medium text-primary underline-offset-4 hover:underline"
                      >
                        {o.order_number}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{o.franchise_locations?.name ?? '—'}</div>
                      {headOffice && o.user_profiles?.full_name && (
                        <div className="text-xs text-muted-foreground">{o.user_profiles.full_name}</div>
                      )}
                    </TableCell>
                    <TableCell className="num whitespace-nowrap" title={dateTime(o.created_at)}>
                      {date(o.created_at)}
                    </TableCell>
                    <TableCell className="num text-right">{integer(o.order_items?.length ?? 0)}</TableCell>
                    <TableCell className="num text-right">{peso(o.total_amount)}</TableCell>
                    <TableCell className="max-w-[260px]">
                      <StatusBadge status={o.status} />
                      {o.status === 'rejected' && o.rejection_reason && (
                        <p className="mt-1 truncate text-xs text-muted-foreground" title={o.rejection_reason}>
                          Note: {o.rejection_reason}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap text-muted-foreground lg:table-cell" title={dateTime(o.updated_at)}>
                      {relative(o.updated_at)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={4} className="font-semibold">
                    {plural(filtered.length, 'order')}
                    {hasFilters && <span className="font-normal text-muted-foreground"> matching filters</span>}
                  </TableCell>
                  <TableCell className="num text-right font-semibold">{peso(filteredTotal)}</TableCell>
                  <TableCell colSpan={2} />
                </TableRow>
              </TableFooter>
            </Table>
          )}
        </Panel>
      </PageBody>
    </>
  );
};

export default OrdersList;
