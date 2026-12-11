import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FileSignature, Package, ScrollText, Truck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Kpi, Panel, EmptyState, ErrorState, RowsSkeleton } from '@/components/app-shell/primitives';
import { StatusBadge } from '@/components/app-shell/StatusBadge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { date, integer, manilaISODate, peso, pesoWhole, plural } from '@/lib/format';
import {
  contractStatus,
  pct,
  poStatus,
  rating,
  supplierTypeLabel,
  type ContractRow,
  type PerformanceRow,
  type PurchaseOrderRow,
  type SupplierProductRow,
  type SupplierRow,
} from '@/components/suppliers/supplier-data';

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="grid grid-cols-[140px_1fr] gap-3 px-4 py-2.5 text-sm">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="min-w-0 break-words">{children || '—'}</dd>
  </div>
);

const SupplierDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const today = manilaISODate();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['supplier', id],
    enabled: !!id,
    staleTime: 60_000,
    queryFn: async () => {
      const [s, perf, contracts, products, pos] = await Promise.all([
        supabase.from('suppliers').select('*').eq('id', id!).maybeSingle(),
        supabase.from('supplier_performance').select('*').eq('supplier_id', id!).order('period_end', { ascending: false }),
        supabase.from('supplier_contracts').select('*').eq('supplier_id', id!).order('end_date', { ascending: false }),
        supabase
          .from('supplier_products')
          .select('id, supplier_id, supplier_sku, unit_cost, minimum_order_quantity, lead_time_days, priority_rank, active, product:products(name, sku, unit_of_measure, category)')
          .eq('supplier_id', id!)
          .order('priority_rank'),
        supabase.from('purchase_orders').select('*').eq('supplier_id', id!).order('order_date', { ascending: false }).limit(20),
      ]);
      for (const r of [s, perf, contracts, products, pos]) if (r.error) throw r.error;
      return {
        supplier: s.data as SupplierRow | null,
        performance: (perf.data ?? []) as PerformanceRow[],
        contracts: (contracts.data ?? []) as ContractRow[],
        products: (products.data ?? []) as unknown as SupplierProductRow[],
        pos: (pos.data ?? []) as PurchaseOrderRow[],
      };
    },
  });

  const s = data?.supplier;
  const latest = data?.performance[0];

  if (isError || (!isLoading && !s)) {
    return (
      <>
        <PageHeader title="Supplier" />
        <PageBody>
          <div className="rounded-lg border bg-card">
            {isError ? (
              <ErrorState title="We couldn't load this supplier." onRetry={() => refetch()} />
            ) : (
              <EmptyState icon={Truck} title="Supplier not found" description="It may have been removed, or the link is incorrect." action={{ label: 'Back to suppliers', href: '/suppliers' }} />
            )}
          </div>
        </PageBody>
      </>
    );
  }

  const openPoTotal = (data?.pos ?? []).filter((p) => !['received', 'cancelled'].includes(p.status)).reduce((n, p) => n + Number(p.total_amount), 0);

  return (
    <>
      <PageHeader
        title={s?.name ?? 'Supplier'}
        description={s ? `${supplierTypeLabel(s.supplier_type)} · ${plural(s.lead_time_days, 'day')} standard lead time` : undefined}
        meta={
          s ? (
            <>
              <StatusBadge status={s.status} />
              {s.code && <span className="font-mono">{s.code}</span>}
              <span>Added {date(s.created_at)}</span>
            </>
          ) : undefined
        }
      />
      <PageBody>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Kpi label="Overall rating" period="Latest review" loading={isLoading} value={rating(latest?.overall_rating)} />
          <Kpi label="On-time delivery" period="Latest review" loading={isLoading} value={pct(latest?.on_time_delivery_rate)} />
          <Kpi label="Products supplied" period="Active" loading={isLoading} value={integer((data?.products ?? []).filter((p) => p.active).length)} />
          <Kpi label="Open purchase orders" period="Not yet received" loading={isLoading} value={pesoWhole(openPoTotal)} />
        </div>

        <div className="grid gap-6 xl:grid-cols-3">
          <Panel title="Supplier details">
            {isLoading || !s ? (
              <RowsSkeleton rows={6} />
            ) : (
              <dl className="divide-y">
                <Field label="Contact person">{s.contact_name}</Field>
                <Field label="Email">{s.contact_email && <a className="hover:underline" href={`mailto:${s.contact_email}`}>{s.contact_email}</a>}</Field>
                <Field label="Phone">{s.contact_phone && <span className="num whitespace-nowrap">{s.contact_phone}</span>}</Field>
                <Field label="Address">{s.address}</Field>
                <Field label="Payment terms">{s.payment_terms}</Field>
                <Field label="Notes">{s.notes}</Field>
              </dl>
            )}
          </Panel>

          <Panel
            className="xl:col-span-2"
            title="Products supplied"
            description="Supplier cost per unit · head office sets branch prices separately"
          >
            {isLoading ? (
              <RowsSkeleton rows={5} />
            ) : data?.products.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>Supplier SKU</TableHead>
                    <TableHead className="text-right">Unit cost (₱)</TableHead>
                    <TableHead className="text-right">Min. order</TableHead>
                    <TableHead className="text-right">Lead time</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.products.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>
                        <div className="font-medium">{p.product?.name ?? '—'}</div>
                        {p.product?.category && <div className="text-xs text-muted-foreground">{p.product.category}</div>}
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-xs">{p.supplier_sku ?? '—'}</TableCell>
                      <TableCell className="num text-right">{p.unit_cost === null ? '—' : peso(p.unit_cost)}</TableCell>
                      <TableCell className="num whitespace-nowrap text-right">
                        {integer(p.minimum_order_quantity)} {p.product?.unit_of_measure ?? ''}
                      </TableCell>
                      <TableCell className="num whitespace-nowrap text-right">{p.lead_time_days === null ? '—' : plural(p.lead_time_days, 'day')}</TableCell>
                      <TableCell>
                        <StatusBadge status={p.active ? 'active' : 'inactive'} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <EmptyState icon={Package} title="No products linked to this supplier" compact />
            )}
          </Panel>
        </div>

        <div className="grid gap-6 xl:grid-cols-2">
          <Panel title="Purchase orders" description="Most recent 20">
            {isLoading ? (
              <RowsSkeleton rows={3} />
            ) : data?.pos.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>PO no.</TableHead>
                    <TableHead>Ordered</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Amount (₱)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.pos.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="whitespace-nowrap font-mono text-xs">
                        <Link to={`/suppliers/purchase-orders/${p.id}`} className="hover:underline">
                          {p.po_number}
                        </Link>
                      </TableCell>
                      <TableCell className="num whitespace-nowrap">{date(p.order_date)}</TableCell>
                      <TableCell>
                        <StatusBadge {...poStatus(p.status)} />
                      </TableCell>
                      <TableCell className="num text-right">{peso(p.total_amount)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <EmptyState icon={ScrollText} title="No purchase orders with this supplier" compact />
            )}
          </Panel>

          <Panel title="Contracts">
            {isLoading ? (
              <RowsSkeleton rows={2} />
            ) : data?.contracts.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Contract no.</TableHead>
                    <TableHead>Term</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.contracts.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell>
                        <div className="whitespace-nowrap font-mono text-xs">{c.contract_number ?? '—'}</div>
                        {c.terms && <div className="mt-0.5 text-xs text-muted-foreground">{c.terms}</div>}
                      </TableCell>
                      <TableCell className="num whitespace-nowrap">
                        {date(c.start_date)} – {date(c.end_date)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge {...contractStatus(c, today)} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <EmptyState icon={FileSignature} title="No contracts on file" compact />
            )}
          </Panel>
        </div>
      </PageBody>
    </>
  );
};

export default SupplierDetailsPage;
