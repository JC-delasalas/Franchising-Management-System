import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MoreHorizontal, RefreshCw, Truck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { OrdersAPI, OrderWithItems } from '@/api/ordersNew';
import { useToast } from '@/hooks/use-toast';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Kpi, Panel, EmptyState, ErrorState, RowsSkeleton, Segmented } from '@/components/app-shell/primitives';
import { StatusBadge } from '@/components/app-shell/StatusBadge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { date, dateTime, integer, manilaISODate, peso, plural } from '@/lib/format';

/**
 * Head-office fulfilment: approved orders → processing → shipped → delivered.
 * Each step is a deliberate click; nothing advances automatically.
 * Status changes go through OrdersAPI (status history + franchisee notification).
 */

type View = 'active' | 'ready' | 'transit' | 'delivered';
const VIEW_STATUSES: Record<View, string[]> = {
  active: ['approved', 'processing', 'shipped'],
  ready: ['approved', 'processing'],
  transit: ['shipped'],
  delivered: ['delivered'],
};

const CARRIERS = ['LBC Express', 'JRS Express', '2GO Express', 'Ninja Van', 'Grab Express', 'Lalamove', 'J&T Express', 'GoGo Express', 'Air21', 'PHLPost', 'Own delivery (commissary truck)'];
const METHODS = ['Standard delivery', 'Express delivery', 'Same-day delivery', 'Next-day delivery'];

const emptyForm = { carrier: '', tracking_number: '', shipping_method: '', estimated_delivery_date: '' };
const DAY = 86_400_000;

const ShippingManagement: React.FC = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const view = ((Object.keys(VIEW_STATUSES) as View[]).includes(params.get('view') as View) ? params.get('view') : 'active') as View;

  const [selected, setSelected] = useState<string[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<OrderWithItems | null>(null);
  const [form, setForm] = useState(emptyForm);

  const { data: orders = [], isLoading, isError, refetch, isFetching, dataUpdatedAt } = useQuery({
    queryKey: ['shipping-orders'],
    queryFn: OrdersAPI.getShippingOrders,
    refetchInterval: 30_000,
  });

  const rows = useMemo(
    () =>
      orders
        .filter((o) => VIEW_STATUSES[view].includes(o.status))
        // Work queue views: oldest first. Delivered history: newest first.
        .sort((a, b) =>
          view === 'delivered'
            ? new Date(b.delivered_date ?? b.updated_at).getTime() - new Date(a.delivered_date ?? a.updated_at).getTime()
            : new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        ),
    [orders, view]
  );

  const count = (v: View) => orders.filter((o) => VIEW_STATUSES[v].includes(o.status)).length;
  // Average shipped → delivered time from real dates; "—" when there's nothing to measure.
  const deliveryDays = orders
    .filter((o) => o.status === 'delivered' && o.shipped_date && o.delivered_date)
    .map((o) => (new Date(o.delivered_date!).getTime() - new Date(o.shipped_date!).getTime()) / DAY)
    .filter((d) => d >= 0);
  const avgDays = deliveryDays.length ? deliveryDays.reduce((a, b) => a + b, 0) / deliveryDays.length : null;

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['shipping-orders'] });
    queryClient.invalidateQueries({ queryKey: ['orders-list'] });
  };
  const fail = (title: string) => () =>
    toast({ title, description: 'Nothing was changed. Check your connection, then try again.', variant: 'destructive' });

  const startProcessing = useMutation({
    mutationFn: async (order: OrderWithItems) => {
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase.from('orders').update({ status: 'processing' }).eq('id', order.id);
      if (error) throw error;
      if (u.user) await OrdersAPI.logStatusChange(order.id, order.status, 'processing', u.user.id, 'Processing started');
      return order;
    },
    onSuccess: (o) => {
      toast({ title: `${o.order_number} is now processing`, description: 'Mark it shipped once it leaves the commissary.' });
      refresh();
    },
    onError: fail("Couldn't start processing"),
  });

  const ship = useMutation({
    mutationFn: (order: OrderWithItems) => OrdersAPI.markAsShipped(order.id),
    onSuccess: (o) => {
      toast({ title: `${o.order_number} marked as shipped`, description: 'The branch has been notified.' });
      refresh();
    },
    onError: fail("Couldn't mark as shipped"),
  });

  const deliver = useMutation({
    mutationFn: (order: OrderWithItems) => OrdersAPI.markAsDelivered(order.id),
    onSuccess: (o) => {
      toast({ title: `${o.order_number} marked as delivered`, description: 'The branch has been notified.' });
      refresh();
    },
    onError: fail("Couldn't mark as delivered"),
  });

  const saveOne = useMutation({
    mutationFn: ({ id, info }: { id: string; info: typeof emptyForm }) => OrdersAPI.updateShippingInfo(id, info),
    onSuccess: (o) => {
      toast({ title: 'Delivery details saved', description: `${o.order_number} now shows the updated carrier and tracking.` });
      closeDialog();
      refresh();
    },
    onError: fail("Couldn't save delivery details"),
  });

  const saveBulk = useMutation({
    mutationFn: ({ ids, info }: { ids: string[]; info: typeof emptyForm }) => OrdersAPI.bulkUpdateShipping(ids, info),
    onSuccess: (r) => {
      toast({ title: 'Delivery details saved', description: `Updated ${plural(r.updated, 'order')}.` });
      setSelected([]);
      closeDialog();
      refresh();
    },
    onError: fail("Couldn't save delivery details"),
  });

  const busy = startProcessing.isPending || ship.isPending || deliver.isPending;
  const saving = saveOne.isPending || saveBulk.isPending;

  const openEdit = (o: OrderWithItems | null) => {
    setEditing(o);
    setForm(
      o
        ? {
            carrier: o.carrier ?? '',
            tracking_number: o.tracking_number ?? '',
            shipping_method: o.shipping_method ?? '',
            estimated_delivery_date: o.estimated_delivery_date ? String(o.estimated_delivery_date).slice(0, 10) : '',
          }
        : emptyForm
    );
    setDialogOpen(true);
  };
  function closeDialog() {
    setDialogOpen(false);
    setEditing(null);
    setForm(emptyForm);
  }
  const save = () => {
    // Only send fields that were filled in, so a bulk update never blanks existing values.
    const info = Object.fromEntries(Object.entries(form).filter(([, v]) => v)) as typeof emptyForm;
    if (editing) saveOne.mutate({ id: editing.id, info });
    else saveBulk.mutate({ ids: selected, info });
  };

  const rowIds = rows.map((r) => r.id);
  const allSelected = rowIds.length > 0 && rowIds.every((id) => selected.includes(id));
  const toggleAll = () => setSelected(allSelected ? selected.filter((id) => !rowIds.includes(id)) : [...new Set([...selected, ...rowIds])]);
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const nextStep = (o: OrderWithItems) => {
    if (o.status === 'approved')
      return { label: 'Start processing', pending: 'Starting…', run: () => startProcessing.mutate(o), m: startProcessing };
    if (o.status === 'processing') return { label: 'Mark shipped', pending: 'Saving…', run: () => ship.mutate(o), m: ship };
    if (o.status === 'shipped') return { label: 'Mark delivered', pending: 'Saving…', run: () => deliver.mutate(o), m: deliver };
    return null;
  };

  return (
    <>
      <PageHeader
        title="Shipping"
        description="Approved orders waiting to go out, and deliveries on the way to branches."
        meta={dataUpdatedAt ? <span>Updated {dateTime(new Date(dataUpdatedAt))} · Amounts in PHP</span> : undefined}
        actions={
          <>
            {selected.length > 0 && (
              <Button size="sm" onClick={() => openEdit(null)}>
                Update delivery details ({integer(selected.length)})…
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={isFetching ? 'animate-spin' : undefined} aria-hidden="true" />
              {isFetching ? 'Refreshing…' : 'Refresh'}
            </Button>
          </>
        }
      />
      <PageBody>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Kpi label="Ready to ship" value={integer(count('ready'))} period="Approved or processing" loading={isLoading} href="/shipping-management?view=ready" />
          <Kpi label="In transit" value={integer(count('transit'))} period="Shipped, not yet received" loading={isLoading} href="/shipping-management?view=transit" />
          <Kpi label="Delivered" value={integer(count('delivered'))} period="All time" loading={isLoading} href="/shipping-management?view=delivered" />
          <Kpi
            label="Average delivery time"
            value={avgDays === null ? '—' : `${avgDays.toFixed(1)} days`}
            period={avgDays === null ? 'No completed deliveries yet' : `Shipped to received · ${plural(deliveryDays.length, 'order')}`}
            loading={isLoading}
          />
        </div>

        <Panel title="Fulfilment queue" description="Oldest first. Each step notifies the branch." bodyClassName="p-0">
          <div className="border-b px-4 py-3">
            <Segmented
              label="Filter by stage"
              value={view}
              onChange={(v) => {
                setSelected([]);
                setParams(v === 'active' ? {} : { view: v }, { replace: true });
              }}
              options={[
                { value: 'active', label: `Open ${isLoading ? '' : integer(count('active'))}`.trim() },
                { value: 'ready', label: `Ready to ship ${isLoading ? '' : integer(count('ready'))}`.trim() },
                { value: 'transit', label: `In transit ${isLoading ? '' : integer(count('transit'))}`.trim() },
                { value: 'delivered', label: `Delivered ${isLoading ? '' : integer(count('delivered'))}`.trim() },
              ]}
            />
          </div>
          {isLoading ? (
            <RowsSkeleton rows={5} />
          ) : isError ? (
            <ErrorState title="We couldn't load the fulfilment queue." onRetry={() => refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={Truck}
              compact
              title={view === 'delivered' ? 'No delivered orders yet' : 'Nothing to ship right now'}
              description={
                view === 'delivered'
                  ? 'Orders appear here once they are marked delivered.'
                  : 'Orders appear here as soon as head office approves them.'
              }
              action={view === 'delivered' ? undefined : { label: 'Go to order approvals', href: '/order-approvals' }}
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-10">
                    <Checkbox checked={allSelected} onCheckedChange={toggleAll} aria-label="Select all orders in this view" />
                  </TableHead>
                  <TableHead>Order</TableHead>
                  <TableHead>Branch</TableHead>
                  <TableHead className="text-right">Amount (₱)</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Carrier and tracking</TableHead>
                  <TableHead>{view === 'delivered' ? 'Delivered' : 'Est. delivery'}</TableHead>
                  <TableHead className="w-[1%] text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((o) => {
                  const step = nextStep(o);
                  const running = step && step.m.isPending && step.m.variables?.id === o.id;
                  return (
                    <TableRow key={o.id} data-state={selected.includes(o.id) ? 'selected' : undefined}>
                      <TableCell>
                        <Checkbox
                          checked={selected.includes(o.id)}
                          onCheckedChange={() => toggle(o.id)}
                          aria-label={`Select ${o.order_number}`}
                        />
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Link to={`/orders/${o.id}`} className="font-mono text-xs font-medium text-primary underline-offset-4 hover:underline">
                          {o.order_number}
                        </Link>
                        <div className="text-xs text-muted-foreground" title={dateTime(o.created_at)}>
                          Ordered {date(o.created_at, { month: 'short', day: 'numeric' })} · {plural(o.order_items?.length ?? 0, 'item')}
                        </div>
                      </TableCell>
                      <TableCell className="min-w-[200px]">
                        <div className="font-medium">{o.franchise_locations?.name ?? '—'}</div>
                        <div className="text-xs text-muted-foreground">{o.franchise_locations?.city ?? ''}</div>
                      </TableCell>
                      <TableCell className="num text-right">{peso(o.total_amount)}</TableCell>
                      <TableCell>
                        <StatusBadge status={o.status} />
                      </TableCell>
                      <TableCell>
                        {o.carrier || o.tracking_number ? (
                          <>
                            <div>{o.carrier ?? '—'}</div>
                            {o.tracking_number && (
                              <div className="whitespace-nowrap font-mono text-xs text-muted-foreground">{o.tracking_number}</div>
                            )}
                          </>
                        ) : (
                          <span className="text-muted-foreground">Not set</span>
                        )}
                      </TableCell>
                      <TableCell className="num whitespace-nowrap">
                        {view === 'delivered' ? date(o.delivered_date) : date(o.estimated_delivery_date)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-2">
                          {step && (
                            <Button size="sm" variant={o.status === 'approved' ? 'outline' : 'default'} onClick={step.run} disabled={busy}>
                              {running ? step.pending : step.label}
                            </Button>
                          )}
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="size-8" aria-label={`More actions for ${o.order_number}`}>
                                <MoreHorizontal aria-hidden="true" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onSelect={() => openEdit(o)}>Edit delivery details…</DropdownMenuItem>
                              <DropdownMenuItem asChild>
                                <Link to={`/orders/${o.id}`}>View order</Link>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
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

      <Dialog open={dialogOpen} onOpenChange={(o) => (o ? setDialogOpen(true) : !saving && closeDialog())}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editing ? `Delivery details for ${editing.order_number}` : `Delivery details for ${plural(selected.length, 'order')}`}
            </DialogTitle>
            <DialogDescription>
              {editing
                ? `${editing.franchise_locations?.name ?? 'Branch'} sees these details on the order.`
                : 'Only the fields you fill in are applied; empty fields keep each order’s current value.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="carrier">Carrier</Label>
              <Select value={form.carrier} onValueChange={(v) => setForm({ ...form, carrier: v })}>
                <SelectTrigger id="carrier">
                  <SelectValue placeholder="Choose a carrier" />
                </SelectTrigger>
                <SelectContent>
                  {[...new Set([...CARRIERS, ...(form.carrier ? [form.carrier] : [])])].map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tracking_number">Tracking number</Label>
              <Input
                id="tracking_number"
                className="font-mono"
                value={form.tracking_number}
                onChange={(e) => setForm({ ...form, tracking_number: e.target.value })}
                placeholder="e.g. LBC1234567890"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="shipping_method">Delivery method</Label>
              <Select value={form.shipping_method} onValueChange={(v) => setForm({ ...form, shipping_method: v })}>
                <SelectTrigger id="shipping_method">
                  <SelectValue placeholder="Choose a method" />
                </SelectTrigger>
                <SelectContent>
                  {[...new Set([...METHODS, ...(form.shipping_method ? [form.shipping_method] : [])])].map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="estimated_delivery_date">Estimated delivery date</Label>
              <Input
                id="estimated_delivery_date"
                type="date"
                value={form.estimated_delivery_date}
                onChange={(e) => setForm({ ...form, estimated_delivery_date: e.target.value })}
                min={manilaISODate()}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving ? 'Saving…' : 'Save delivery details'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default ShippingManagement;
