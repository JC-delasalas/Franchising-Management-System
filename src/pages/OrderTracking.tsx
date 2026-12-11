import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { PackageSearch } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { OrdersAPI, OrderWithItems } from '@/api/ordersNew';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Panel, EmptyState, ErrorState, RowsSkeleton } from '@/components/app-shell/primitives';
import { StatusBadge, statusMeta } from '@/components/app-shell/StatusBadge';
import { OrderLineItemsTable, useIsHeadOffice } from '@/components/orders/OrderLineItems';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { date, dateTime, plural, relative } from '@/lib/format';

/**
 * Order detail for head office and franchisees (RLS decides what each can read).
 * The activity log reads order_status_history as recorded; it is never edited here.
 */

interface HistoryRow {
  id: string;
  previous_status: string | null;
  new_status: string;
  changed_by: string | null;
  notes: string | null;
  created_at: string;
}

const EVENT_LABEL: Record<string, string> = {
  draft: 'Saved as draft',
  pending_approval: 'Submitted for approval',
  approved: 'Approved by head office',
  rejected: 'Returned by head office',
  processing: 'Processing started',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  shipping_info_updated: 'Delivery details updated',
  bulk_shipping_update: 'Delivery details updated',
};
const EVENT_TONE: Record<string, string> = {
  approved: 'bg-success',
  delivered: 'bg-success',
  rejected: 'bg-destructive',
  pending_approval: 'bg-warning',
  shipped: 'bg-info',
  processing: 'bg-info',
};

const REDUNDANT_NOTES = new Set(['approved', 'order submitted', 'order marked as shipped', 'order marked as delivered', 'processing started']);

const PAYMENT_LABEL: Record<string, string> = {
  bank_transfer: 'Bank transfer',
  gcash: 'GCash',
  cash_on_delivery: 'Cash on delivery',
  credit_card: 'Card',
  debit_card: 'Card',
};

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div>
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="mt-0.5 text-sm">{children}</dd>
  </div>
);

const OrderTracking: React.FC = () => {
  const { orderId } = useParams<{ orderId: string }>();
  const headOffice = useIsHeadOffice();

  const { data: order, isLoading, isError, refetch } = useQuery<OrderWithItems | null>({
    queryKey: ['order-tracking', orderId],
    queryFn: () => (orderId ? OrdersAPI.getOrder(orderId) : null),
    enabled: !!orderId,
    refetchInterval: 30_000,
  });

  const history = useQuery({
    queryKey: ['order-history', orderId],
    enabled: !!orderId && !!order,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('order_status_history')
        .select('id, previous_status, new_status, changed_by, notes, created_at')
        .eq('order_id', orderId!)
        .order('created_at', { ascending: false });
      if (error) throw error;
      const rows = (data ?? []) as HistoryRow[];
      // Names of who acted. Head office staff profiles are readable by franchisees (RLS).
      const ids = [...new Set(rows.map((r) => r.changed_by).filter(Boolean))] as string[];
      const names = new Map<string, string>();
      if (ids.length) {
        const { data: people } = await supabase.from('user_profiles').select('id, full_name').in('id', ids);
        for (const p of people ?? []) if (p.full_name) names.set(p.id, p.full_name);
      }
      return rows.map((r) => ({ ...r, actor: r.changed_by ? names.get(r.changed_by) ?? null : null }));
    },
  });

  if (isLoading) {
    return (
      <>
        <PageHeader title="Order" description="Loading order details…" />
        <PageBody>
          <Panel title="Items">
            <RowsSkeleton rows={4} />
          </Panel>
        </PageBody>
      </>
    );
  }

  if (isError || !order) {
    return (
      <>
        <PageHeader title="Order" />
        <PageBody>
          <Panel title="Order details">
            {isError ? (
              <ErrorState title="We couldn't load this order." onRetry={() => refetch()} />
            ) : (
              <EmptyState
                icon={PackageSearch}
                title="Order not found"
                description="It may have been removed, or it belongs to a branch you don't have access to."
                action={{ label: 'Back to orders', href: '/orders' }}
              />
            )}
          </Panel>
        </PageBody>
      </>
    );
  }

  const branch = order.franchise_locations;
  const placedBy = order.user_profiles?.full_name;
  const hasShipping = !!(order.carrier || order.tracking_number || order.shipping_method || order.estimated_delivery_date);
  const addr = order.shipping_address;
  const events = history.data ?? [];
  // Older orders may not have a "submitted" history row; the placement time is always known.
  const hasSubmitEvent = events.some((e) => e.new_status === 'pending_approval' || e.new_status === 'draft');

  return (
    <>
      <PageHeader
        title={`Order ${order.order_number}`}
        description={
          <>
            {branch?.name ?? 'Branch not set'}
            {placedBy ? ` · placed by ${placedBy}` : ''} · {dateTime(order.created_at)}
          </>
        }
        meta={
          <>
            <StatusBadge status={order.status} />
            {(order.priority === 'urgent' || order.priority === 'high') && (
              <Badge variant={order.priority === 'urgent' ? 'danger' : 'warning'}>
                {order.priority === 'urgent' ? 'Urgent' : 'High priority'}
              </Badge>
            )}
            <span title={dateTime(order.updated_at)}>Last updated {relative(order.updated_at)}</span>
          </>
        }
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link to="/orders">All orders</Link>
            </Button>
            {headOffice && order.status === 'pending_approval' && (
              <Button size="sm" asChild>
                <Link to="/order-approvals">Review in approval queue</Link>
              </Button>
            )}
            {headOffice && ['approved', 'processing', 'shipped'].includes(order.status) && (
              <Button size="sm" asChild>
                <Link to="/shipping-management">Manage delivery</Link>
              </Button>
            )}
            {!headOffice && ['delivered', 'rejected', 'cancelled'].includes(order.status) && (
              <Button size="sm" asChild>
                <Link to="/product-catalog">{order.status === 'rejected' ? 'Place a corrected order' : 'Order again'}</Link>
              </Button>
            )}
          </>
        }
      />
      <PageBody>
        {order.status === 'rejected' && (
          <div role="status" className="rounded-lg border border-destructive/30 bg-danger-soft px-4 py-3">
            <p className="text-sm font-medium">Head office returned this order with a note</p>
            <p className="mt-1 text-sm">{order.rejection_reason || 'No note was added.'}</p>
            {!headOffice && (
              <p className="mt-1 text-xs text-muted-foreground">
                Nothing was charged. You can place a corrected order from the catalog.
              </p>
            )}
          </div>
        )}
        {order.status === 'pending_approval' && !headOffice && (
          <div role="status" className="rounded-lg border bg-warning-soft px-4 py-3 text-sm">
            Submitted {relative(order.created_at)} and waiting for head office approval. You'll get a notification once it's reviewed.
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Panel
              title="Items"
              description={`${plural(order.order_items?.length ?? 0, 'line')} · amounts in PHP`}
              bodyClassName="p-0"
            >
              <OrderLineItemsTable
                items={order.order_items ?? []}
                totals={order}
              />
            </Panel>

            {hasShipping && (
              <Panel title="Delivery">
                <dl className="grid gap-4 px-4 py-3 sm:grid-cols-4">
                  <Field label="Carrier">{order.carrier ?? '—'}</Field>
                  <Field label="Tracking number">
                    {order.tracking_number ? (
                      <span className="whitespace-nowrap font-mono text-xs">{order.tracking_number}</span>
                    ) : (
                      '—'
                    )}
                  </Field>
                  <Field label="Method">
                    {order.shipping_method ? order.shipping_method.replace(/^\w/, (c) => c.toUpperCase()) : '—'}
                  </Field>
                  <Field label={order.delivered_date ? 'Delivered' : 'Estimated delivery'}>
                    {order.delivered_date ? date(order.delivered_date) : date(order.estimated_delivery_date)}
                  </Field>
                </dl>
              </Panel>
            )}
          </div>

          <div className="space-y-6">
            <Panel title="Details">
              <dl className="space-y-3 px-4 py-3">
                <Field label="Branch">
                  {branch?.name ?? '—'}
                  {branch?.city && <span className="text-muted-foreground"> · {branch.city}</span>}
                </Field>
                <Field label="Deliver to">
                  {addr ? (
                    <>
                      <span className="block">{addr.recipient_name}</span>
                      <span className="block text-muted-foreground">
                        {addr.address_line_1}, {addr.city}, {addr.state_province} {addr.postal_code}
                      </span>
                    </>
                  ) : (
                    branch?.address ?? '—'
                  )}
                </Field>
                <Field label="Payment method">
                  {order.payment_methods?.type ? PAYMENT_LABEL[order.payment_methods.type] ?? statusMeta(order.payment_methods.type).label : '—'}
                </Field>
                {order.order_notes && <Field label="Note from branch">{order.order_notes}</Field>}
              </dl>
            </Panel>

            <Panel title="Activity" description="Status changes, newest first">
              {history.isLoading ? (
                <RowsSkeleton rows={3} />
              ) : history.isError ? (
                <ErrorState title="We couldn't load the activity log." onRetry={() => history.refetch()} />
              ) : (
                <ol className="px-4 py-3">
                  {[
                    ...events.map((e) => ({
                      key: e.id,
                      status: e.new_status,
                      label: EVENT_LABEL[e.new_status] ?? statusMeta(e.new_status).label,
                      at: e.created_at,
                      actor: e.actor,
                      // Seeded/system notes that only repeat the event name add noise.
                      note: e.notes && !REDUNDANT_NOTES.has(e.notes.trim().toLowerCase()) ? e.notes : null,
                    })),
                    ...(hasSubmitEvent
                      ? []
                      : [{ key: 'placed', status: 'pending_approval', label: 'Order placed', at: order.created_at, actor: placedBy ?? null, note: null }]),
                  ].map((e, i, arr) => (
                    <li key={e.key} className="relative flex gap-3 pb-4 last:pb-0">
                      {i < arr.length - 1 && <span className="absolute left-[4px] top-3 h-full w-px bg-border" aria-hidden="true" />}
                      <span
                        className={cn('relative mt-1.5 size-[9px] shrink-0 rounded-full ring-2 ring-card', EVENT_TONE[e.status] ?? 'bg-muted-foreground/50')}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{e.label}</p>
                        <p className="text-xs text-muted-foreground" title={dateTime(e.at)}>
                          {dateTime(e.at)}
                          {e.actor ? ` · ${e.actor}` : ''}
                        </p>
                        {e.note && <p className="mt-1 text-sm text-muted-foreground">{e.note}</p>}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </Panel>
          </div>
        </div>
      </PageBody>
    </>
  );
};

export default OrderTracking;
