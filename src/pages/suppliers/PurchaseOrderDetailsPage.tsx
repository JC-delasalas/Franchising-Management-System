import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ScrollText } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Panel, EmptyState, ErrorState, RowsSkeleton } from '@/components/app-shell/primitives';
import { StatusBadge } from '@/components/app-shell/StatusBadge';
import { date, dateTime, manilaISODate, peso, plural } from '@/lib/format';
import { daysUntil, poStatus, type PurchaseOrderRow } from '@/components/suppliers/supplier-data';

interface Detail extends PurchaseOrderRow {
  supplier: { id: string; name: string; code: string | null; contact_name: string | null; contact_email: string | null; contact_phone: string | null; payment_terms: string | null } | null;
  location: { name: string; location_code: string | null } | null;
  order: { id: string; order_number: string | null } | null;
}

const Row: React.FC<{ label: string; children: React.ReactNode; narrow?: boolean }> = ({ label, children, narrow }) => (
  <div className={`grid gap-3 px-4 py-2.5 text-sm ${narrow ? 'grid-cols-[112px_1fr]' : 'grid-cols-[160px_1fr]'}`}>
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="min-w-0 break-words">{children ?? '—'}</dd>
  </div>
);

const PurchaseOrderDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const today = manilaISODate();

  const { data: po, isLoading, isError, refetch } = useQuery({
    queryKey: ['purchase-order', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('purchase_orders')
        .select(
          '*, supplier:suppliers(id, name, code, contact_name, contact_email, contact_phone, payment_terms), location:franchise_locations(name, location_code), order:orders(id, order_number)'
        )
        .eq('id', id!)
        .maybeSingle();
      if (error) throw error;
      return data as unknown as Detail | null;
    },
  });

  if (isError || (!isLoading && !po)) {
    return (
      <>
        <PageHeader title="Purchase order" />
        <PageBody>
          <div className="rounded-lg border bg-card">
            {isError ? (
              <ErrorState title="We couldn't load this purchase order." onRetry={() => refetch()} />
            ) : (
              <EmptyState icon={ScrollText} title="Purchase order not found" action={{ label: 'Back to purchase orders', href: '/suppliers/purchase-orders' }} />
            )}
          </div>
        </PageBody>
      </>
    );
  }

  const left = po ? daysUntil(po.expected_delivery_date, today) : null;
  const open = po && !['received', 'cancelled'].includes(po.status);

  return (
    <>
      <PageHeader
        title={po ? `Purchase order ${po.po_number}` : 'Purchase order'}
        description={po?.supplier?.name}
        meta={
          po ? (
            <>
              <StatusBadge {...poStatus(po.status)} />
              <span>Last updated {dateTime(po.updated_at)}</span>
            </>
          ) : undefined
        }
      />
      <PageBody>
        <div className="grid gap-6 lg:grid-cols-3">
          <Panel className="lg:col-span-2" title="Order summary">
            {isLoading || !po ? (
              <RowsSkeleton rows={6} />
            ) : (
              <dl className="divide-y">
                <Row label="PO number">
                  <span className="font-mono text-xs">{po.po_number}</span>
                </Row>
                <Row label="Order date">{date(po.order_date)}</Row>
                <Row label="Expected delivery">
                  {date(po.expected_delivery_date)}
                  {open && left !== null && po.status !== 'draft' && (
                    <span className="ml-2 text-muted-foreground">{left < 0 ? `${plural(-left, 'day')} past expected date` : left === 0 ? 'Due today' : `in ${plural(left, 'day')}`}</span>
                  )}
                </Row>
                <Row label="Deliver to">{po.location ? po.location.name : 'Head office / commissary'}</Row>
                <Row label="Linked branch order">
                  {po.order ? (
                    <Link className="font-mono text-xs hover:underline" to={`/orders/${po.order.id}`}>
                      {po.order.order_number ?? po.order.id.slice(0, 8)}
                    </Link>
                  ) : (
                    '—'
                  )}
                </Row>
                <Row label="Notes">{po.notes || '—'}</Row>
                <div className="flex items-center justify-between bg-muted/40 px-4 py-3">
                  <dt className="text-sm font-semibold">Order total</dt>
                  <dd className="num text-base font-semibold">{peso(po.total_amount)}</dd>
                </div>
              </dl>
            )}
          </Panel>

          <Panel
            title="Supplier"
            actions={
              po?.supplier ? (
                <Link to={`/suppliers/${po.supplier.id}`} className="text-xs font-medium text-primary hover:underline">
                  View supplier
                </Link>
              ) : undefined
            }
          >
            {isLoading || !po ? (
              <RowsSkeleton rows={4} />
            ) : po.supplier ? (
              <dl className="divide-y">
                <Row narrow label="Name">{po.supplier.name}</Row>
                <Row narrow label="Contact">{po.supplier.contact_name || '—'}</Row>
                <Row narrow label="Email">{po.supplier.contact_email || '—'}</Row>
                <Row narrow label="Phone">{po.supplier.contact_phone || '—'}</Row>
                <Row narrow label="Payment terms">{po.supplier.payment_terms || '—'}</Row>
              </dl>
            ) : (
              <EmptyState title="No supplier linked" compact />
            )}
          </Panel>
        </div>
      </PageBody>
    </>
  );
};

export default PurchaseOrderDetailsPage;
