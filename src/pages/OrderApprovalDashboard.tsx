import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardCheck, RefreshCw } from 'lucide-react';
import { OrdersAPI, OrderWithItems } from '@/api/ordersNew';
import { useToast } from '@/hooks/use-toast';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Kpi, Panel, EmptyState, ErrorState, RowsSkeleton } from '@/components/app-shell/primitives';
import { StatusBadge } from '@/components/app-shell/StatusBadge';
import { OrderLineItemsTable, unitCount } from '@/components/orders/OrderLineItems';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { dateTime, integer, peso, pesoWhole, plural, relative } from '@/lib/format';

/**
 * Head-office approval queue for branch supply orders.
 *
 * Rules (CLAUDE.md / enterprise-ui §8):
 * - Oldest first; show how long each order has waited. Nothing auto-escalates or auto-approves.
 * - Approve is one click. Returning requires a reason the franchisee will see.
 * - OrdersAPI.approveOrder / rejectOrder update the order, write an order_approvals row and
 *   status history (audit), and notify the franchisee. Don't bypass them.
 * - Toward franchisees the DB status `rejected` is labelled "Returned".
 */

const HOUR = 3_600_000;
const branchName = (o: OrderWithItems) => o.franchise_locations?.name ?? 'Branch not set';

const OrderApprovalDashboard: React.FC = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [reviewing, setReviewing] = useState<OrderWithItems | null>(null);
  const [returning, setReturning] = useState<OrderWithItems | null>(null);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState(false);

  const { data, isLoading, isError, refetch, isFetching, dataUpdatedAt } = useQuery({
    queryKey: ['pending-orders'],
    queryFn: OrdersAPI.getPendingOrders,
    refetchInterval: 30_000,
  });

  // Oldest first: the order that has waited longest is the one to act on.
  const queue = useMemo(
    () => [...(data ?? [])].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()),
    [data]
  );
  const totalValue = queue.reduce((s, o) => s + (Number(o.total_amount) || 0), 0);
  const branches = new Set(queue.map((o) => o.franchise_location_id ?? o.id)).size;
  const oldest = queue[0];

  const afterAction = () => {
    queryClient.invalidateQueries({ queryKey: ['pending-orders'] });
    queryClient.invalidateQueries({ queryKey: ['shell-badges'] });
    queryClient.invalidateQueries({ queryKey: ['shipping-orders'] });
    queryClient.invalidateQueries({ queryKey: ['orders-list'] });
  };

  const approve = useMutation({
    mutationFn: (order: OrderWithItems) => OrdersAPI.approveOrder(order.id),
    onSuccess: (_res, order) => {
      toast({
        title: `${order.order_number} approved`,
        description: `${branchName(order)} has been notified. The order now appears in Shipping, ready to process.`,
      });
      setReviewing(null);
      afterAction();
    },
    onError: (_e, order) =>
      toast({
        title: `Couldn't approve ${order.order_number}`,
        description: 'Nothing was changed. Check your connection, then try again.',
        variant: 'destructive',
      }),
  });

  const decline = useMutation({
    mutationFn: ({ order, note }: { order: OrderWithItems; note: string }) => OrdersAPI.rejectOrder(order.id, note),
    onSuccess: (_res, { order }) => {
      toast({
        title: `${order.order_number} returned to ${branchName(order)}`,
        description: 'The franchisee has been notified with your note and can place a corrected order.',
      });
      setReturning(null);
      setReviewing(null);
      setReason('');
      afterAction();
    },
    onError: (_e, { order }) =>
      toast({
        title: `Couldn't return ${order.order_number}`,
        description: 'Nothing was changed. Check your connection, then try again.',
        variant: 'destructive',
      }),
  });

  const openReturn = (order: OrderWithItems) => {
    setReason('');
    setReasonError(false);
    setReturning(order);
  };

  const submitReturn = () => {
    if (!returning) return;
    if (!reason.trim()) {
      setReasonError(true);
      document.getElementById('return-reason')?.focus();
      return;
    }
    decline.mutate({ order: returning, note: reason.trim() });
  };

  const isApproving = (id: string) => approve.isPending && approve.variables?.id === id;

  return (
    <>
      <PageHeader
        title="Order approvals"
        description="Supply orders from branches waiting for head office. Oldest first."
        meta={
          dataUpdatedAt ? (
            <span>Updated {dateTime(new Date(dataUpdatedAt))} · Refreshes every 30 seconds · Amounts in PHP</span>
          ) : undefined
        }
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={isFetching ? 'animate-spin' : undefined} aria-hidden="true" />
              {isFetching ? 'Refreshing…' : 'Refresh'}
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link to="/orders">All orders</Link>
            </Button>
          </>
        }
      />
      <PageBody>
        <div className="grid gap-4 sm:grid-cols-3">
          <Kpi
            label="Awaiting approval"
            value={integer(queue.length)}
            period="Right now"
            hint={oldest ? `oldest ${relative(oldest.created_at)}` : undefined}
            loading={isLoading}
          />
          <Kpi label="Value awaiting approval" value={pesoWhole(totalValue)} period="Right now" loading={isLoading} />
          <Kpi label="Branches waiting" value={integer(branches)} period="Right now" loading={isLoading} />
        </div>

        <Panel
          title="Approval queue"
          description="Approve sends the order to fulfilment. Returning asks the branch to correct and reorder."
          bodyClassName="p-0"
        >
          {isLoading ? (
            <RowsSkeleton rows={4} />
          ) : isError ? (
            <ErrorState title="We couldn't load the approval queue." onRetry={() => refetch()} />
          ) : queue.length === 0 ? (
            <EmptyState
              icon={ClipboardCheck}
              title="No orders waiting for approval"
              description="New supply orders from branches will appear here, oldest first."
              action={{ label: 'View all orders', href: '/orders' }}
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Order</TableHead>
                  <TableHead>Branch</TableHead>
                  <TableHead className="text-right">Items</TableHead>
                  <TableHead className="text-right">Amount (₱)</TableHead>
                  <TableHead>Waiting since</TableHead>
                  <TableHead className="w-[1%] text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {queue.map((o) => {
                  const waitedHrs = (Date.now() - new Date(o.created_at).getTime()) / HOUR;
                  const lines = o.order_items?.length ?? 0;
                  return (
                    <TableRow key={o.id}>
                      <TableCell className="whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setReviewing(o)}
                          className="font-mono text-xs font-medium text-primary underline-offset-4 hover:underline"
                        >
                          {o.order_number}
                        </button>
                        {(o.priority === 'urgent' || o.priority === 'high') && (
                          <Badge variant={o.priority === 'urgent' ? 'danger' : 'warning'} className="ml-2">
                            {o.priority === 'urgent' ? 'Urgent' : 'High priority'}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{branchName(o)}</div>
                        <div className="text-xs text-muted-foreground">
                          {o.user_profiles?.full_name ? `Placed by ${o.user_profiles.full_name}` : '—'}
                        </div>
                      </TableCell>
                      <TableCell className="num text-right" title={`${plural(unitCount(o.order_items), 'unit')} in total`}>
                        {integer(lines)}
                      </TableCell>
                      <TableCell className="num text-right font-medium">{peso(o.total_amount)}</TableCell>
                      <TableCell className="whitespace-nowrap" title={dateTime(o.created_at)}>
                        <span className={waitedHrs >= 48 ? 'font-medium text-warning' : undefined}>
                          {relative(o.created_at)}
                        </span>
                        {waitedHrs >= 48 && <span className="sr-only"> (waiting more than 2 days)</span>}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right">
                        <div className="flex justify-end gap-2">
                          <Button variant="outline" size="sm" onClick={() => openReturn(o)} disabled={approve.isPending || decline.isPending}>
                            Return…
                          </Button>
                          <Button size="sm" onClick={() => approve.mutate(o)} disabled={approve.isPending || decline.isPending}>
                            {isApproving(o.id) ? 'Approving…' : 'Approve'}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </Panel>
      </PageBody>

      {/* Review panel: line items and notes, so head office can approve without leaving the queue */}
      <Sheet open={!!reviewing} onOpenChange={(o) => !o && setReviewing(null)}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
          {reviewing && (
            <>
              <SheetHeader className="space-y-1 border-b px-5 py-4 text-left">
                <div className="flex items-center gap-2 pr-8">
                  <SheetTitle className="font-mono text-base">{reviewing.order_number}</SheetTitle>
                  <StatusBadge status={reviewing.status} />
                </div>
                <SheetDescription>
                  {branchName(reviewing)}
                  {reviewing.user_profiles?.full_name ? ` · placed by ${reviewing.user_profiles.full_name}` : ''} ·{' '}
                  <span title={dateTime(reviewing.created_at)}>{relative(reviewing.created_at)}</span>
                </SheetDescription>
              </SheetHeader>
              <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
                {reviewing.order_notes && (
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Note from branch</p>
                    <p className="mt-1 text-sm">{reviewing.order_notes}</p>
                  </div>
                )}
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">Deliver to</dt>
                    <dd className="mt-0.5">
                      {reviewing.shipping_address
                        ? `${reviewing.shipping_address.address_line_1}, ${reviewing.shipping_address.city}`
                        : reviewing.franchise_locations?.address ?? '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Priority</dt>
                    <dd className="mt-0.5 capitalize">{reviewing.priority ?? '—'}</dd>
                  </div>
                </dl>
                <div className="rounded-md border">
                  <OrderLineItemsTable compact items={reviewing.order_items ?? []} totals={reviewing} />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 border-t px-5 py-3">
                <Button variant="ghost" size="sm" asChild className="mr-auto">
                  <Link to={`/orders/${reviewing.id}`}>Open full order</Link>
                </Button>
                <Button variant="outline" size="sm" onClick={() => openReturn(reviewing)} disabled={decline.isPending}>
                  Return…
                </Button>
                <Button size="sm" onClick={() => approve.mutate(reviewing)} disabled={approve.isPending}>
                  {isApproving(reviewing.id) ? 'Approving…' : 'Approve order'}
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Return requires a reason; it is shown to the franchisee and kept in the approval history */}
      <Dialog open={!!returning} onOpenChange={(o) => !o && !decline.isPending && setReturning(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Return order {returning?.order_number} to branch</DialogTitle>
            <DialogDescription>
              {returning &&
                `${branchName(returning)} · ${plural(returning.order_items?.length ?? 0, 'item')} · ${peso(returning.total_amount)}. `}
              The branch sees your note and can place a corrected order. This action is recorded in the audit log.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="return-reason">What should the branch change?</Label>
            <Textarea
              id="return-reason"
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (e.target.value.trim()) setReasonError(false);
              }}
              placeholder="e.g. Please reduce the siomai to 10 packs; the commissary is short this week."
              rows={3}
              aria-invalid={reasonError}
              aria-describedby="return-reason-help"
            />
            {reasonError ? (
              <p id="return-reason-help" className="text-xs text-destructive">
                Add a reason so the branch knows what to correct.
              </p>
            ) : (
              <p id="return-reason-help" className="text-xs text-muted-foreground">
                Required. Shown to the franchisee with the order.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReturning(null)} disabled={decline.isPending}>
              Cancel
            </Button>
            <Button onClick={submitReturn} disabled={decline.isPending}>
              {decline.isPending ? 'Returning…' : 'Return order'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default OrderApprovalDashboard;
