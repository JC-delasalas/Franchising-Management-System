import React, { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Package } from 'lucide-react';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Panel, EmptyState, RowsSkeleton } from '@/components/app-shell/primitives';
import { StatusBadge } from '@/components/app-shell/StatusBadge';
import { OrderTotals } from '@/components/ordering/OrderTotals';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { OrdersAPI, OrderWithItems } from '@/api/ordersNew';
import { dateTime, integer, peso, plural } from '@/lib/format';

/**
 * Shown right after checkout. The order is awaiting head-office approval;
 * this page never implies it is confirmed for delivery.
 */
const PAYMENT_LABEL: Record<string, string> = {
  bank_transfer: 'Bank transfer',
  credit_card: 'Credit card',
  debit_card: 'Debit card',
  gcash: 'GCash',
  maya: 'Maya',
  paymaya: 'Maya',
  cash: 'Cash',
  cod: 'Cash on delivery',
  check: 'Check',
};

const STATUS_NOTE: Record<string, string> = {
  pending_approval: "Head office is reviewing your order. You'll get a notification once it's approved.",
  approved: 'Your order is approved and will be prepared for delivery.',
  processing: 'Your order is being prepared.',
  shipped: 'Your order is on the way.',
  delivered: 'Your order has been delivered.',
};

const OrderConfirmation: React.FC = () => {
  const { orderId } = useParams<{ orderId: string }>();
  const qc = useQueryClient();

  // Checkout clears the cart just before navigating here; refresh the sidebar cart badge.
  useEffect(() => {
    const t = setTimeout(() => qc.invalidateQueries({ queryKey: ['shell-badges'] }), 800);
    return () => clearTimeout(t);
  }, [qc]);

  const { data: order, isLoading, error } = useQuery<OrderWithItems | null>({
    queryKey: ['order', orderId],
    queryFn: () => (orderId ? OrdersAPI.getOrder(orderId) : null),
    enabled: !!orderId,
  });

  if (isLoading) {
    return (
      <>
        <PageHeader title="Order placed" />
        <PageBody>
          <Panel title="Items">
            <RowsSkeleton rows={4} />
          </Panel>
        </PageBody>
      </>
    );
  }

  if (error || !order) {
    return (
      <>
        <PageHeader title="Order not found" />
        <PageBody>
          <div className="rounded-lg border bg-card shadow-xs">
            <EmptyState
              icon={Package}
              title="We couldn't find this order"
              description="It may belong to another branch, or the link is incomplete. Your orders are listed under My orders."
              action={{ label: 'Go to my orders', href: '/orders' }}
            />
          </div>
        </PageBody>
      </>
    );
  }

  const pm = order.payment_methods as (OrderWithItems['payment_methods'] & { metadata?: Record<string, string> }) | undefined;
  const ship = order.shipping_address as (OrderWithItems['shipping_address'] & { address_line_2?: string; phone_number?: string }) | undefined;
  const note =
    order.status === 'rejected'
      ? `Head office returned this order${order.rejection_reason ? `: ${order.rejection_reason}` : '.'}`
      : STATUS_NOTE[order.status] ?? null;

  return (
    <>
      <PageHeader
        title={`Order ${order.order_number}`}
        description="Sent to head office for approval."
        meta={
          <>
            <StatusBadge status={order.status} />
            <span>Placed {dateTime(order.created_at)}</span>
          </>
        }
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link to="/product-catalog">Continue shopping</Link>
            </Button>
            <Button asChild size="sm">
              <Link to={`/orders/${order.id}`}>View order</Link>
            </Button>
          </>
        }
      />

      <PageBody>
        {order.status === 'pending_approval' && (
          <div className="flex gap-3 rounded-lg border border-success/30 bg-success-soft px-4 py-3 text-sm" role="status">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
            <div>
              <p className="font-medium">Your order was sent to head office</p>
              <p className="text-foreground/80">{note}</p>
            </div>
          </div>
        )}

        <div className="grid items-start gap-6 lg:grid-cols-3">
          <div className="min-w-0 space-y-6 lg:col-span-2">
            <Panel title="Items" description={plural(order.order_items?.length ?? 0, 'product')}>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead className="text-right">Quantity</TableHead>
                    <TableHead className="hidden text-right sm:table-cell">Unit price (₱)</TableHead>
                    <TableHead className="text-right">Line total (₱)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(order.order_items ?? []).map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <p className="font-medium">{item.products?.name ?? '—'}</p>
                        {item.products?.sku && <p className="font-mono text-xs text-muted-foreground">{item.products.sku}</p>}
                      </TableCell>
                      <TableCell className="num whitespace-nowrap text-right">
                        {integer(item.quantity)} {item.products?.unit_of_measure ?? ''}
                      </TableCell>
                      <TableCell className="num hidden text-right sm:table-cell">{peso(item.unit_price)}</TableCell>
                      <TableCell className="num text-right font-medium">
                        {peso(item.line_total ?? Number(item.quantity) * Number(item.unit_price))}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Panel>

            <div className="grid gap-6 md:grid-cols-2">
              <Panel title="Delivery address">
                <div className="space-y-0.5 p-4 text-sm">
                  {ship ? (
                    <>
                      <p className="font-medium">{ship.recipient_name}</p>
                      <p className="text-muted-foreground">
                        {[ship.address_line_1, ship.address_line_2].filter(Boolean).join(', ')}
                      </p>
                      <p className="text-muted-foreground">
                        {[ship.city, ship.state_province, ship.postal_code].filter(Boolean).join(', ')}
                      </p>
                    </>
                  ) : (
                    <p className="text-muted-foreground">—</p>
                  )}
                </div>
              </Panel>
              <Panel title="Payment method">
                <div className="space-y-0.5 p-4 text-sm">
                  {pm ? (
                    <>
                      <p className="font-medium">{pm.metadata?.nickname || PAYMENT_LABEL[pm.type] || pm.type}</p>
                      {pm.metadata?.nickname && <p className="text-muted-foreground">{PAYMENT_LABEL[pm.type] ?? pm.type}</p>}
                    </>
                  ) : (
                    <p className="text-muted-foreground">—</p>
                  )}
                </div>
              </Panel>
            </div>

            {order.order_notes && (
              <Panel title="Notes for head office">
                <p className="whitespace-pre-line p-4 text-sm">{order.order_notes}</p>
              </Panel>
            )}
          </div>

          <Panel title="Order summary">
            <div className="space-y-5 p-4">
              <OrderTotals
                subtotal={order.subtotal}
                shipping={order.shipping_amount}
                vat={order.tax_amount}
                vatLabel="VAT"
                total={order.total_amount}
              />
              <div className="border-t pt-4">
                <h3 className="text-sm font-medium">What happens next</h3>
                <ol className="mt-2 space-y-2 text-sm text-muted-foreground">
                  {['Head office reviews your order', 'Once approved, the order is prepared', "You'll be notified when it ships"].map((s, i) => (
                    <li key={s} className="flex gap-2.5">
                      <span className="num grid size-5 shrink-0 place-items-center rounded-full border text-2xs font-medium text-foreground">
                        {i + 1}
                      </span>
                      {s}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </Panel>
        </div>
      </PageBody>
    </>
  );
};

export default OrderConfirmation;
